import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { BannerAd, BannerAdSize } from 'react-native-google-mobile-ads';

import { BANNER_AD_UNIT_ID, isAdFree } from '@/lib/ads';
import { fetchEntitlementSummary } from '@/lib/entitlements';

/**
 * Renders nothing for a paying user — not hidden, absent, so it never
 * reserves layout space anywhere it's mounted. For a Free user, renders a
 * single adaptive banner. Mount at the bottom of any screen that shows
 * wallpaper content — see the design spec's placement list (exactly four
 * screens: Today, Archive list, Favorites list, wallpaper detail).
 *
 * While the entitlement check is in flight, and if it fails, this shows
 * nothing — failing toward "no ad" rather than "show an ad" on error,
 * since showing one to a paying user because of a transient network
 * problem would be worse than a free user occasionally not seeing one.
 *
 * Re-checks on every focus (useFocusEffect), not just on mount — a plain
 * mount-once check went stale the moment a user logged in or bought
 * something without this screen actually remounting (found by Kai: ads
 * kept showing for an already-unlocked account until a language switch or
 * app kill happened to force a remount). Matches the same
 * re-check-on-focus pattern favorites.tsx already uses for its own
 * account-dependent data.
 */
export function AdBanner() {
  const { width } = useWindowDimensions();
  const [adFree, setAdFree] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      fetchEntitlementSummary()
        .then((summary) => {
          if (!cancelled) setAdFree(isAdFree(summary));
        })
        .catch(() => {
          if (!cancelled) setAdFree(true);
        });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  if (adFree !== false) return null;

  // An adaptive banner sizes itself to the full window width, not to its
  // parent. Archive and Favorites put this inside a horizontally padded
  // container, which pushed the banner right and clipped its right edge —
  // so give it a window-wide wrapper and center that on the parent, which
  // cancels out whatever padding the parent has.
  return (
    <View style={{ width, alignSelf: 'center' }}>
      <BannerAd
        unitId={BANNER_AD_UNIT_ID}
        size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
        onAdFailedToLoad={() => {}}
      />
    </View>
  );
}
