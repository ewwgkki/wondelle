import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { Platform } from "react-native";

import { clearCachedFavorites, getCachedFavoriteIds } from "./favorites-cache";

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    "Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY — copy .env.example to .env and fill them in.",
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // localStorage doesn't exist on native, so persist sessions via AsyncStorage there.
    // On web, fall back to supabase-js's default (browser localStorage).
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // PKCE puts the password-reset link's token in a `?code=` query param
    // instead of a `#access_token=...` URL fragment — the query-param form is
    // what Expo Router's deep-link routing can actually read as a route param.
    flowType: "pkce",
  },
});

/**
 * Favorites/downloads need a stable user id but this app has no sign-up flow yet —
 * we use Supabase's anonymous auth so every device gets a real auth.uid() without
 * asking the user to create an account. Requires "Allow anonymous sign-ins" to be
 * turned on in the Supabase dashboard (Authentication → Settings).
 */
export async function ensureAnonymousSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;

  const { data: signInData, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  if (!signInData.session) throw new Error("Anonymous sign-in returned no session");
  return signInData.session;
}

/**
 * Turns the current anonymous session into a real account by attaching
 * email + password credentials to it — same auth.users row, same id, so
 * existing favorites/downloads (keyed on that id) keep working with no
 * migration step.
 */
export async function registerAccount(email: string, password: string) {
  const { data, error } = await supabase.auth.updateUser({ email, password });
  if (error) throw error;
  return data;
}

/**
 * Signs into an existing account, replacing whatever session (anonymous or
 * otherwise) was active on this device. Before switching, this merges in
 * this device's local favorites cache (see favorites-cache.ts) — reading
 * favorites off the *current* anonymous session's server-side rows isn't
 * enough, because each logout creates a brand-new random anonymous user,
 * so anything favorited under a since-abandoned anonymous session from an
 * earlier logout/login cycle would otherwise be permanently orphaned. The
 * local cache is what actually survives all of that.
 */
export async function loginWithPassword(email: string, password: string) {
  const cachedFavoriteIds = await getCachedFavoriteIds();

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;

  if (cachedFavoriteIds.length > 0 && data.user) {
    const rows = cachedFavoriteIds.map((wallpaper_id) => ({
      wallpaper_id,
      user_id: data.user!.id,
    }));
    // ignoreDuplicates so a wallpaper already favorited on the target
    // account (matching the table's (user_id, wallpaper_id) unique
    // constraint) doesn't turn this into a failed insert.
    await supabase.from("favorites").upsert(rows, { onConflict: "user_id,wallpaper_id", ignoreDuplicates: true });
  }

  return data;
}

/**
 * Logs out, then immediately opens a fresh anonymous session so the app
 * keeps working (favorites, view counts, etc.) without forcing the person
 * through login again — mirrors how the app already behaves for anyone
 * who's never registered.
 */
export async function logoutToAnonymous() {
  await supabase.auth.signOut();
  return ensureAnonymousSession();
}

/**
 * Permanently deletes the signed-in account and everything tied to it
 * (see supabase/add_delete_account.sql), then clears this device's local
 * favorites cache and opens a fresh anonymous session so the app keeps
 * working — same end state as logging out, minus any trace of the account.
 * signOut is local-scope: the server-side user no longer exists, so a
 * global sign-out request would just error.
 */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc("delete_my_account");
  if (error) throw error;
  await clearCachedFavorites();
  await supabase.auth.signOut({ scope: "local" });
  return ensureAnonymousSession();
}

/**
 * Sends a password-reset email whose link deep-links back into this app at
 * the reset-password screen. `Linking.createURL` builds the right URL for
 * both a standalone build (custom `mobile://` scheme) and an Expo Go dev
 * session, so this doesn't need to hardcode either form.
 */
export async function requestPasswordReset(email: string) {
  const redirectTo = Linking.createURL("menu/account/reset-password");
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw error;
}

/**
 * Exchanges the one-time `code` from a password-reset deep link for a
 * recovery session, then sets the new password on it.
 */
export async function confirmPasswordReset(code: string, newPassword: string) {
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
  const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
  if (updateError) throw updateError;
}

/**
 * Right after the app creates its anonymous session, a query can briefly land on a
 * backend node that hasn't caught up with that brand-new session token yet, and gets
 * rejected with a "JWT issued at future" style error even though the token is fine.
 * This retries once after a short wait for that specific transient case only.
 */
export async function queryWithJwtRetry<T>(
  run: () => PromiseLike<{ data: T; error: { message: string } | null }>,
): Promise<{ data: T; error: { message: string } | null }> {
  const result = await run();
  if (result.error && /jwt/i.test(result.error.message)) {
    await new Promise((resolve) => setTimeout(resolve, 800));
    return run();
  }
  return result;
}

/**
 * Every browsing surface (thumbnails, the detail carousel) reads this
 * instead of `image_url` directly — both compressed derivatives are a
 * fraction of the size of the original PNG (which decodes slowly enough to
 * cause a visible flash on the detail screen's swipe carousel), generated
 * at upload time by the admin form and scripts/publish-batch.mjs.
 *
 * Prefers `preview_url` (485px/50% JPEG — 2026-09-18 起 40%，09-19 再提到 50%, exists specifically
 * so browsing can look a bit sharper than what free-tier downloads get),
 * falling back to `compressed_url` (485px/32%) for older rows published
 * before `preview_url` existed, then the original for rows from even
 * before compression existed at all.
 *
 * Do NOT use this for the free-tier "save to photos" fallback — see
 * `freeDownloadImageUrl` below. The whole reason these are two separate
 * fields (not one bumped-quality `compressed_url`) is so improving what
 * browsing looks like never quietly also improves what a non-paying user
 * can download, which would undercut the paid original-quality unlock.
 */
export function displayImageUrl(wallpaper: Pick<Wallpaper, "image_url" | "compressed_url" | "preview_url">) {
  return wallpaper.preview_url ?? wallpaper.compressed_url ?? wallpaper.image_url;
}

/**
 * The free-tier (no unlock credits, no full-unlock purchase) fallback for
 * "save to photos" — deliberately pinned to `compressed_url`, never
 * `preview_url`, so this stays exactly as blurry as it's always been
 * regardless of how much nicer `displayImageUrl` makes browsing look. A
 * user with credits/a full unlock never reaches this function — see
 * `components/wallpaper-detail-view.tsx`'s `saveToDevice`, which serves `image_url`
 * directly for anyone `canDownloadOriginal` says yes to.
 */
export function freeDownloadImageUrl(wallpaper: Pick<Wallpaper, "image_url" | "compressed_url">) {
  return wallpaper.compressed_url ?? wallpaper.image_url;
}

/**
 * Extracts a readable message from anything that might be thrown — a real
 * Error, or a Supabase PostgrestError (a plain `{ message, details, hint,
 * code }` object thrown as-is from table queries, not an Error subclass —
 * `String()` on one of these gives the useless "[object Object]").
 */
export function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const message = (err as { message: unknown }).message;
    if (typeof message === "string") return message;
  }
  return String(err);
}

export type Wallpaper = {
  id: string;
  date: string;
  // 当天第几张（1 = 今日页默认显示的那张）。一天可以发多张，见
  // supabase/multi_wallpaper_per_day.sql 和 lib/wallpaper-order.ts。
  day_order: number;
  theme: string;
  category_id: string | null;
  title_cn: string;
  title_en: string | null;
  story_cn: string;
  story_en: string | null;
  tags: string[] | null;
  image_url: string;
  compressed_url: string | null;
  preview_url: string | null;
  thumbnail_url: string | null;
  width: number | null;
  height: number | null;
  generation_method: string;
  // 总赞数 / 总分享次数，由数据库维护（supabase/likes_and_shares.sql）。
  // 那个 SQL 跑之前的老数据里没有这两列，读的时候按 0 处理。
  like_count?: number;
  share_count?: number;
};

export type Favorite = {
  id: string;
  user_id: string;
  wallpaper_id: string;
  created_at: string;
};

export type AppRelease = {
  id: string;
  platform: "android" | "ios";
  version: string;
  apk_url: string | null;
  release_notes: string | null;
  created_at: string;
};

/**
 * "Contact Wondelle" feedback from the About screen — write-only from the
 * client (contact_messages has no select policy), Kai reads these via the
 * Supabase dashboard's Table Editor directly, no email/notification
 * infrastructure needed. ensureAnonymousSession() so even a never-
 * registered browser gets a user_id attached, same as favorites/downloads.
 */
export async function submitContactMessage(message: string) {
  const session = await ensureAnonymousSession();
  const { error } = await supabase.from("contact_messages").insert({ user_id: session.user.id, message });
  if (error) throw error;
}

/**
 * Most recent published release row for a platform, or null if none has
 * been published yet — used by the About screen's "check for update" button.
 */
export async function fetchLatestRelease(platform: "android" | "ios") {
  const { data, error } = await supabase
    .from("app_releases")
    .select("*")
    .eq("platform", platform)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle<AppRelease>();
  if (error) throw error;
  return data;
}

/**
 * Simple dotted-number version compare (e.g. "1.2.0" vs "1.10.0") — returns
 * true if `remote` is newer than `current`. Good enough for our own
 * self-published version strings; not a full semver implementation (no
 * pre-release tags), which we don't use.
 */
export function isNewerVersion(current: string, remote: string) {
  const currentParts = current.split(".").map((part) => parseInt(part, 10) || 0);
  const remoteParts = remote.split(".").map((part) => parseInt(part, 10) || 0);
  const length = Math.max(currentParts.length, remoteParts.length);
  for (let i = 0; i < length; i++) {
    const a = remoteParts[i] ?? 0;
    const b = currentParts[i] ?? 0;
    if (a !== b) return a > b;
  }
  return false;
}
