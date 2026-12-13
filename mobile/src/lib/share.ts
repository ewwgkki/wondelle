import * as Clipboard from 'expo-clipboard';
import { Platform, ToastAndroid } from 'react-native';
import Share from 'react-native-share';

import { displayTitle, displayStory, type Language } from '@/lib/i18n';
import { ensureAnonymousSession, supabase, type Wallpaper } from '@/lib/supabase';

// Google Play only for now (2026-11-10, Kai). A China APK build will get its
// own link later (docs/release/china-version-plan.md).
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.wondelle.app';

// The first sentence of the story: enough to hook, not the whole thing.
// Splits on a line break or a sentence-ending mark (CN or EN), keeps the
// mark, and caps very long sentences so the message stays short.
export function storyTeaser(story: string, maxLength = 100): string {
  const trimmed = story.trim();
  const match = trimmed.match(/^[^\n]*?[。！？!?…]+|^[^\n]*?\.(?=\s|$)|^[^\n]+/);
  const first = (match?.[0] ?? trimmed).trim();
  return first.length > maxLength ? first.slice(0, maxLength).trimEnd() + '…' : first;
}

export function shareMessage(wallpaper: Wallpaper, language: Language): string {
  const title = displayTitle(wallpaper, language);
  const teaser = storyTeaser(displayStory(wallpaper, language));
  return language === 'en'
    ? `“${title}”\n${teaser}\n\nFrom Wondelle · one wallpaper and one little story, every day\n${PLAY_STORE_URL}`
    : `《${title}》\n${teaser}\n\n来自 Wondelle · 每天一张壁纸，配一个小故事\n${PLAY_STORE_URL}`;
}

/**
 * Opens the phone's own share sheet with the poster image (see
 * components/share-poster.tsx) plus the text message. Apps that keep text
 * alongside an image (WhatsApp, SMS) get both; WeChat drops the text, so the
 * text is also copied to the clipboard first, with a toast saying so, for
 * anyone who wants to paste it in.
 *
 * Counted as one share as soon as the sheet is about to open — the phone
 * never tells the app whether anything was actually sent, so this includes
 * "opened and cancelled" (see supabase/likes_and_shares.sql). Dismissing the
 * sheet is not an error.
 */
export async function openShareSheet(
  wallpaper: Wallpaper,
  language: Language,
  posterUri: string,
  copiedToast: string
): Promise<void> {
  const message = shareMessage(wallpaper, language);
  await Clipboard.setStringAsync(message).catch(() => {});
  if (Platform.OS === 'android') ToastAndroid.show(copiedToast, ToastAndroid.LONG);

  ensureAnonymousSession()
    .then(() => supabase.rpc('record_wallpaper_share', { target_id: wallpaper.id }))
    .catch(() => {});

  await Share.open({
    url: posterUri.startsWith('file://') ? posterUri : `file://${posterUri}`,
    type: 'image/jpeg',
    message,
    title: displayTitle(wallpaper, language),
    failOnCancel: false,
  });
}
