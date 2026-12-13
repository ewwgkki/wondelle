import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useIAP, type Purchase } from 'expo-iap';

export const PRODUCT_IDS = {
  UNLOCK_30: 'unlock_30',
  UNLOCK_ALL: 'unlock_all',
  UPGRADE_TO_ALL: 'upgrade_to_all',
} as const;

export type ProductId = (typeof PRODUCT_IDS)[keyof typeof PRODUCT_IDS];

const ALL_PRODUCT_IDS: string[] = Object.values(PRODUCT_IDS);

function isKnownProductId(id: string): id is ProductId {
  return (ALL_PRODUCT_IDS as string[]).includes(id);
}

/**
 * Thin wrapper around expo-iap for this app's specific three products.
 * `onPurchaseUpdate` is called once per purchase event reported by the store —
 * the caller (the paywall screen) is responsible for calling the
 * verify-purchase Edge Function and only then finishing the transaction,
 * so a network failure between "Google confirms payment" and "our server
 * verifies it" leaves the purchase pending rather than silently lost (see
 * recoverPendingPurchases below, called on every app launch).
 *
 * NOTE on deviation from the original plan: the installed expo-iap version
 * (5.6.2) does not return purchases from `getAvailablePurchases()` — that
 * call returns `Promise<void>` and instead updates the hook's own
 * `availablePurchases` state. `recoverPendingPurchases` here triggers that
 * refresh; read `pendingPurchases` (reactive, filtered to this app's three
 * product ids) for the actual list once the refresh resolves.
 */
export function useIapPurchase(onPurchaseUpdate: (purchase: Purchase) => void) {
  const {
    connected,
    products,
    availablePurchases,
    fetchProducts,
    requestPurchase,
    finishTransaction,
    getAvailablePurchases,
  } = useIAP({
    onPurchaseSuccess: (purchase) => onPurchaseUpdate(purchase),
    onPurchaseError: (error) => console.warn('IAP purchase error:', error),
  });

  const fetchedRef = useRef(false);
  useEffect(() => {
    if (connected && !fetchedRef.current) {
      fetchedRef.current = true;
      fetchProducts({ skus: ALL_PRODUCT_IDS, type: 'in-app' });
    }
  }, [connected, fetchProducts]);

  const purchase = useCallback(
    async (productId: ProductId) => {
      await requestPurchase({
        request: { google: { skus: [productId] } },
        type: 'in-app',
      });
    },
    [requestPurchase]
  );

  const finish = useCallback(
    async (p: Purchase) => {
      await finishTransaction({ purchase: p, isConsumable: false });
    },
    [finishTransaction]
  );

  /**
   * Purchases Google confirmed but that never got past our Edge Function
   * verification (app killed mid-flow, network drop) — surfaced here so
   * the caller can re-run verification for them. Call this once when the
   * paywall screen mounts, then read `pendingPurchases` (below) for the
   * result once the refresh completes.
   */
  const recoverPendingPurchases = useCallback(async () => {
    await getAvailablePurchases();
  }, [getAvailablePurchases]);

  // Filtering: only surface purchases for products this app actually
  // knows about (in case the store ever returns something else, e.g. a
  // leftover product id from a previous release), AND only ones not yet
  // acknowledged. For non-consumables, Android's getAvailablePurchases()
  // returns every purchase the account has ever owned — acknowledged or
  // not — not just unfinished ones, so without this second check, a paid
  // user would have their already-fully-processed purchase re-enter this
  // "pending" list (and re-trigger the verifying-purchase UI) on every
  // single visit to the paywall screen. iOS purchases have no equivalent
  // flag here since they're not in play yet (Google Play only for V1).
  const pendingPurchases = useMemo(
    () =>
      availablePurchases.filter(
        (p) => isKnownProductId(p.productId) && !('isAcknowledgedAndroid' in p && p.isAcknowledgedAndroid)
      ),
    [availablePurchases]
  );

  return { connected, products, purchase, finish, recoverPendingPurchases, pendingPurchases };
}
