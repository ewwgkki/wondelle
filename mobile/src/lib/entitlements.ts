import { supabase, queryWithJwtRetry } from './supabase';

export type EntitlementSummary = {
  creditsPurchased: number;
  creditsUsed: number;
  fullUnlockBefore: string | null; // ISO date, or null if never bought unlock_all/upgrade_to_all
};

/**
 * Reads the current user's row from user_entitlements. A user who has
 * never purchased anything has no row at all — that's the common case
 * for a free user, not an error, so this returns all-zeros rather than
 * throwing.
 */
export async function fetchEntitlementSummary(): Promise<EntitlementSummary> {
  const { data, error } = await queryWithJwtRetry(() =>
    supabase
      .from('user_entitlements')
      .select('credits_purchased, credits_used, full_unlock_before')
      .maybeSingle()
  );
  if (error) throw new Error(error.message);
  if (!data) return { creditsPurchased: 0, creditsUsed: 0, fullUnlockBefore: null };
  return {
    creditsPurchased: data.credits_purchased,
    creditsUsed: data.credits_used,
    fullUnlockBefore: data.full_unlock_before,
  };
}

/**
 * Whether the current user can download this wallpaper's original file —
 * either it's individually unlocked, or a full-unlock purchase covers its
 * publish date. Delegates to the database function rather than
 * reimplementing the date-boundary logic client-side, so there's exactly
 * one place (can_download_original in Supabase) that can get it wrong.
 */
export async function canDownloadOriginal(wallpaperId: string): Promise<boolean> {
  const { data, error } = await queryWithJwtRetry(() =>
    supabase.rpc('can_download_original', { p_wallpaper_id: wallpaperId })
  );
  if (error) throw new Error(error.message);
  return data ?? false;
}

/**
 * Spends one credit unlocking this wallpaper's original permanently.
 * Throws if the user has no credits left (caller must not invoke this
 * without confirming with the user first — see components/wallpaper-detail-view.tsx's
 * saveToDevice, which always shows a confirm dialog before calling this).
 * Returns the remaining credit count after spending.
 */
export async function spendCredit(wallpaperId: string): Promise<number> {
  const { data, error } = await queryWithJwtRetry(() =>
    supabase.rpc('unlock_wallpaper', { p_wallpaper_id: wallpaperId })
  );
  if (error) throw new Error(error.message);
  return data as number;
}
