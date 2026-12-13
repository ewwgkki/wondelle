import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Purchase } from 'expo-iap';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useTheme } from '@/hooks/use-theme';
import { fetchEntitlementSummary, type EntitlementSummary } from '@/lib/entitlements';
import { PRODUCT_IDS, useIapPurchase, type ProductId } from '@/lib/iap';
import { useLanguage } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';

async function verifyPurchase(purchase: Purchase): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (!accessToken) throw new Error('Not logged in');

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const response = await fetch(`${supabaseUrl}/functions/v1/verify-purchase`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ productId: purchase.productId, purchaseToken: purchase.purchaseToken }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error ?? `Verification failed (${response.status})`);
  }
}

export default function UnlockScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { t } = useLanguage();
  const { isAnonymous } = useAuthSession();
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
  const [verifying, setVerifying] = useState(false);
  // Reentrancy guard: the live purchase-success path and the "Restore
  // purchases" recovery path can both deliver the same still-unfinished
  // purchase concurrently (expo-iap's own dedup doesn't cover
  // getAvailablePurchases). Tokens are removed in the `finally` below, so
  // the explicit Retry-verification button (which re-invokes this function
  // after a real failure) still works.
  const inFlightTokens = useRef(new Set<string>());

  const refreshEntitlements = useCallback(() => {
    fetchEntitlementSummary().then(setEntitlements).catch(() => setEntitlements(null));
  }, []);

  const handlePurchaseUpdate = useCallback(
    async (completedPurchase: Purchase) => {
      // purchaseToken is typed string | null | undefined on expo-iap's
      // Purchase union; normalize once so the Set<string> guard below
      // type-checks. A purchase genuinely missing a token would fail
      // verification anyway, so the empty-string fallback is inert.
      const token = completedPurchase.purchaseToken ?? '';
      if (inFlightTokens.current.has(token)) return;
      inFlightTokens.current.add(token);
      setVerifying(true);
      try {
        await verifyPurchase(completedPurchase);
        // Entitlement is granted server-side inside verifyPurchase() —
        // refresh as soon as THAT succeeds, not after finish(). finish()
        // is purely the Play Billing acknowledgment step; it has no
        // bearing on whether the user is actually entitled.
        refreshEntitlements();
        try {
          await finish(completedPurchase);
        } catch (finishErr) {
          // The purchase is already verified and entitled at this point —
          // a finish() failure (e.g. it was already finished by a
          // concurrent delivery) must never read to the user as a failed
          // purchase.
          console.warn('finish() failed after a verified purchase:', finishErr);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Google already has the money at this point — never let this be a
        // dead end. Retry re-runs verification for the same purchase
        // object; it's still sitting unfinished in expo-iap's local queue
        // until finish() succeeds, so this is safe to repeat. The copy says
        // so plainly (a bare "Purchase failed (404)" read as "the money is
        // gone"); the technical detail stays underneath for support.
        Alert.alert(t('verifyFailedTitle'), `${t('verifyFailedMessage')}\n\n${message}`, [
          { text: t('unlockCancelButton'), style: 'cancel' },
          { text: t('verifyRetryButton'), onPress: () => handlePurchaseUpdate(completedPurchase) },
        ]);
      } finally {
        inFlightTokens.current.delete(token);
        setVerifying(false);
      }
    },
    // `finish` is deliberately omitted here: it comes from
    // useIapPurchase(handlePurchaseUpdate) below, so this callback and
    // `finish` have a circular definition order — listing `finish` as a
    // dependency would reference it before its `const` declaration
    // (TDZ ReferenceError) on every render. The callback body still reads
    // the current `finish` via closure when it actually runs, same as the
    // pre-fix version of this screen.
    [refreshEntitlements, t]
  );

  const { connected, products, purchase, finish, recoverPendingPurchases, pendingPurchases } =
    useIapPurchase(handlePurchaseUpdate);

  // expo-iap@5.6.2's Product type (node_modules/expo-iap/build/types.d.ts,
  // ProductCommon) carries the store's localized price under `displayPrice`
  // and identifies the product via `id` — NOT `productId` (that name only
  // exists on the separate `Purchase` type). Confirmed directly against the
  // installed package's types during Task 6.
  const priceFor = useCallback(
    (productId: ProductId) => products.find((p) => p.id === productId)?.displayPrice ?? '',
    [products]
  );

  useEffect(() => {
    if (!isAnonymous) refreshEntitlements();
  }, [isAnonymous, refreshEntitlements]);

  // Recover any purchase Google confirmed but that never made it through
  // verification (app killed mid-flow, network drop). expo-iap@5.6.2's
  // getAvailablePurchases() returns Promise<void> and updates reactive
  // state instead of returning the list — recoverPendingPurchases() (in
  // iap.ts) just triggers that refresh; the actual list arrives via the
  // pendingPurchases field below once it resolves.
  //
  // Skipped while anonymous: the device's local Google Play purchase
  // history survives sign-out, so a signed-out user who still has an
  // unfinished purchase sitting on the device would otherwise trigger this
  // automatically on mount and immediately hit verify-purchase's "A
  // registered account is required to purchase" 403 — which reads as a
  // broken purchase even though the user never tapped anything. Re-runs
  // once they log back in, since isAnonymous flips and is a dependency.
  useEffect(() => {
    if (!connected || isAnonymous) return;
    recoverPendingPurchases();
  }, [connected, isAnonymous, recoverPendingPurchases]);

  useEffect(() => {
    if (isAnonymous) return;
    pendingPurchases.forEach(handlePurchaseUpdate);
  }, [pendingPurchases, handlePurchaseUpdate, isAnonymous]);

  async function handleBuy(productId: ProductId) {
    if (isAnonymous) {
      Alert.alert(t('signInRequiredTitle'), t('signInRequiredMessage'));
      // The account hub (not the register screen directly) offers both
      // Register and Log in — someone who already has an account needs a
      // way to reach the login screen too, not just a dead end at
      // registration.
      router.push('/menu/account');
      return;
    }
    try {
      await purchase(productId);
    } catch (err) {
      // A synchronous store rejection (not connected, validation failure)
      // never reaches onPurchaseSuccess/onPurchaseError inside useIAP —
      // it rejects this call directly.
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('purchaseFailedTitle'), message);
    }
  }

  const hasCredits = (entitlements?.creditsPurchased ?? 0) > 0;
  const hasFullUnlock = !!entitlements?.fullUnlockBefore;

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('unlockScreenTitle')}
        </ThemedText>

        {verifying && <ThemedText themeColor="textSecondary">{t('verifyingPurchase')}</ThemedText>}

        {!hasFullUnlock && !hasCredits && (
          <Pressable
            disabled={verifying}
            style={[styles.card, { backgroundColor: theme.backgroundElement, opacity: verifying ? 0.5 : 1 }]}
            onPress={() => handleBuy(PRODUCT_IDS.UNLOCK_30)}>
            <ThemedText type="smallBold">
              {t('unlock30Title')} · {priceFor(PRODUCT_IDS.UNLOCK_30)}
            </ThemedText>
            <ThemedText themeColor="textSecondary">{t('unlock30Description')}</ThemedText>
          </Pressable>
        )}

        {!hasFullUnlock && !hasCredits && (
          <Pressable
            disabled={verifying}
            style={[styles.card, { backgroundColor: theme.backgroundElement, opacity: verifying ? 0.5 : 1 }]}
            onPress={() => handleBuy(PRODUCT_IDS.UNLOCK_ALL)}>
            <ThemedText type="smallBold">
              {t('unlockAllTitle')} · {priceFor(PRODUCT_IDS.UNLOCK_ALL)}
            </ThemedText>
            <ThemedText themeColor="textSecondary">{t('unlockAllDescription')}</ThemedText>
          </Pressable>
        )}

        {!hasFullUnlock && hasCredits && (
          <Pressable
            disabled={verifying}
            style={[styles.card, { backgroundColor: theme.backgroundElement, opacity: verifying ? 0.5 : 1 }]}
            onPress={() => handleBuy(PRODUCT_IDS.UPGRADE_TO_ALL)}>
            <ThemedText type="smallBold">
              {t('upgradeToAllTitle')} · {priceFor(PRODUCT_IDS.UPGRADE_TO_ALL)}
            </ThemedText>
            <ThemedText themeColor="textSecondary">{t('upgradeToAllDescription')}</ThemedText>
          </Pressable>
        )}

        {hasFullUnlock && <ThemedText themeColor="textSecondary">{t('unlockStatusAll')}</ThemedText>}

        {/* Triggers the same refresh as the mount effect above; the
            pendingPurchases effect picks up whatever comes back and
            re-runs handlePurchaseUpdate for each. The inFlightTokens guard
            in handlePurchaseUpdate makes this safe to tap even while a
            just-completed purchase is still mid-verify. */}
        <Pressable disabled={verifying} onPress={() => recoverPendingPurchases()}>
          <ThemedText type="link" style={{ opacity: verifying ? 0.5 : 1 }}>
            {t('restorePurchases')}
          </ThemedText>
        </Pressable>
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  heading: {
    marginTop: Spacing.two,
  },
  card: {
    padding: Spacing.three,
    borderRadius: Spacing.two,
    gap: Spacing.one,
  },
});
