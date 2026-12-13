import mobileAds from 'react-native-google-mobile-ads';

import type { EntitlementSummary } from './entitlements';

/**
 * Real production Banner Ad Unit ID (AdMob), swapped in 2026-10-08 for the
 * Google Play production release — see docs/release/android-release-build.md.
 * Never point this back at the Google-SDK-provided test banner constant for
 * a build that ships to Play, including testing tracks (BusinessModel.md:
 * dev/debug/internal-testing must use test ads, never real ones — this
 * constant only changes for the production profile).
 */
export const BANNER_AD_UNIT_ID: string = 'ca-app-pub-9433354157598529/9371096664';

/**
 * Whether this user should never see an ad — true the moment they've
 * bought anything, permanently (using up credits doesn't undo it; they
 * paid, ads stopping was part of what they paid for). Pure function over
 * the same EntitlementSummary shape fetchEntitlementSummary() already
 * returns — no new query, no new table.
 */
export function isAdFree(summary: Pick<EntitlementSummary, 'creditsPurchased' | 'fullUnlockBefore'>): boolean {
  return summary.creditsPurchased > 0 || summary.fullUnlockBefore !== null;
}

/**
 * Initializes the Google Mobile Ads SDK once at app startup. Must never
 * block or crash app launch if it fails (no network yet, SDK issue,
 * whatever) — AdBanner's own entitlement check already fails toward "no
 * ad" on any problem, so a dead SDK here just means free users don't see
 * banners until it recovers.
 */
export function initAds(): void {
  mobileAds()
    .initialize()
    .catch(() => {});
}
