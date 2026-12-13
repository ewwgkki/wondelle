import { Link, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useAuthSession } from '@/hooks/use-auth-session';
import { useTheme } from '@/hooks/use-theme';
import { fetchEntitlementSummary, type EntitlementSummary } from '@/lib/entitlements';
import { useLanguage } from '@/lib/i18n';
import { deleteMyAccount, logoutToAnonymous } from '@/lib/supabase';

export default function AccountScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { session, isAnonymous, loading } = useAuthSession();
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [entitlements, setEntitlements] = useState<EntitlementSummary | null>(null);
  const { t, unlockStatusUsed } = useLanguage();

  useEffect(() => {
    if (loading || isAnonymous) return;
    fetchEntitlementSummary()
      .then(setEntitlements)
      .catch(() => setEntitlements(null));
  }, [loading, isAnonymous]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutToAnonymous();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('logoutFailedTitle'), message);
    } finally {
      setLoggingOut(false);
    }
  };

  const runDelete = async () => {
    setDeleting(true);
    try {
      await deleteMyAccount();
      Alert.alert(t('deleteAccountDoneTitle'), t('deleteAccountDoneMessage'));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      Alert.alert(t('deleteAccountFailedTitle'), message);
    } finally {
      setDeleting(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(t('deleteAccountConfirmTitle'), t('deleteAccountConfirmMessage'), [
      { text: t('unlockCancelButton'), style: 'cancel' },
      { text: t('deleteAccountConfirmAction'), style: 'destructive', onPress: runDelete },
    ]);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right', 'bottom']}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <ThemedText type="link">{t('back')}</ThemedText>
        </Pressable>

        <ThemedText type="subtitle" style={styles.heading}>
          {t('account')}
        </ThemedText>

        {loading && <ThemedText>{t('loadingText')}</ThemedText>}

        {!loading && isAnonymous && (
          <ThemedView style={styles.actions}>
            <ThemedText themeColor="textSecondary">{t('accountNotSignedIn')}</ThemedText>
            <Link href="/menu/account/register" asChild>
              <Pressable style={StyleSheet.flatten([styles.button, { backgroundColor: theme.accent }])}>
                <ThemedText type="smallBold" style={{ color: theme.background }}>
                  {t('accountRegisterButton')}
                </ThemedText>
              </Pressable>
            </Link>
            <Link href="/menu/account/login" asChild>
              <Pressable style={StyleSheet.flatten([styles.button, { backgroundColor: theme.backgroundElement }])}>
                <ThemedText type="smallBold">{t('accountLoginButton')}</ThemedText>
              </Pressable>
            </Link>
          </ThemedView>
        )}

        {!loading && !isAnonymous && (
          <ThemedView style={styles.actions}>
            <ThemedText themeColor="textSecondary">{session?.user.email}</ThemedText>
            {entitlements && (
              <ThemedText themeColor="textSecondary">
                {entitlements.fullUnlockBefore
                  ? t('unlockStatusAll')
                  : entitlements.creditsPurchased > 0
                    ? unlockStatusUsed(entitlements.creditsUsed, entitlements.creditsPurchased)
                    : t('unlockStatusNone')}
              </ThemedText>
            )}
            <Pressable
              style={[styles.button, { backgroundColor: theme.backgroundElement }, (loggingOut || deleting) && styles.buttonBusy]}
              onPress={handleLogout}
              disabled={loggingOut || deleting}>
              <ThemedText type="smallBold">{loggingOut ? t('accountLoggingOut') : t('accountLogoutButton')}</ThemedText>
            </Pressable>
            <Pressable
              style={[styles.deleteButton, (deleting || loggingOut) && styles.buttonBusy]}
              onPress={handleDelete}
              disabled={deleting || loggingOut}>
              <ThemedText type="small" themeColor="textSecondary">
                {deleting ? t('accountDeleting') : t('accountDeleteButton')}
              </ThemedText>
            </Pressable>
          </ThemedView>
        )}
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
  actions: {
    gap: Spacing.three,
  },
  button: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.two,
    alignItems: 'center',
  },
  buttonBusy: {
    opacity: 0.6,
  },
  // Deliberately quiet — a destructive, rarely-wanted action shouldn't sit
  // right under Log out looking like an equal option.
  deleteButton: {
    paddingVertical: Spacing.two,
    alignItems: 'center',
  },
});
