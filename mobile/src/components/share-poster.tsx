import { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { Image, PixelRatio, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { Fonts } from '@/constants/theme';
import type { Language } from '@/lib/i18n';
import { storyTeaser } from '@/lib/share';
import { displayImageUrl, type Wallpaper } from '@/lib/supabase';

/**
 * The image that gets shared: the wallpaper on top, then the title(s), the
 * first sentence of the story, a QR code to the Play listing, and one brand
 * line. Built because WeChat drops any text that comes along with a shared
 * image — with the words and the QR code inside the picture, nothing can be
 * lost however many times it's forwarded (2026-11-10, Kai picked this over
 * WeChat's own SDK).
 *
 * Text follows the app language: English shows English only; Chinese shows
 * the Chinese title and sentence with the English ones under them (when the
 * wallpaper has English text). The bottom brand line is the same English
 * line in both.
 *
 * Mounted once, off-screen, rendering nothing until `capture()` is called.
 * Everything is laid out on a fixed 1080-pixel-wide canvas (sizes below are
 * in output pixels, converted to layout units by `px`) so the poster comes
 * out the same on every phone, whatever its screen density.
 */

export type SharePosterHandle = {
  capture: (wallpaper: Wallpaper, language: Language) => Promise<string>;
};

const POSTER_WIDTH = 1080;
const px = (n: number) => n / PixelRatio.get();
const IMAGE_LOAD_TIMEOUT_MS = 30000;

const C = { bg: '#FAF6EC', text: '#3C3B33', sub: '#77736A', accent: '#7E9879', rule: '#E4DECF' };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "2026-11-10" → "Nov 10" (no year, per Share_date.md). Formatted by hand
// from the wallpaper's own date string, so it never shifts a day with the
// phone's time zone.
function posterDate(date: string): string {
  const [, m, d] = date.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

// Watermark geometry, in output pixels, tuned against Kai's reference
// poster: the baseline starts at (20, 272) — left of the image's edge, in
// the cream border — and rises at -14° across the image's top-left corner.
// ElsieMi Script's ascent is 0.9em; WM_PAD gives the swashes, which reach
// past the glyph box, room so Android doesn't clip them.
const WM_SIZE = 142;
const WM_ASCENT = WM_SIZE * 0.9;
const WM_PAD = 40;
const WM_BASELINE = { x: 20, y: 272 };

type Job = { wallpaper: Wallpaper; language: Language };

export const SharePoster = forwardRef<SharePosterHandle>(function SharePoster(_props, ref) {
  const [job, setJob] = useState<Job | null>(null);
  const viewRef = useRef<View>(null);
  // Resolves once both images (wallpaper + QR code) have loaded.
  const loadedRef = useRef<{ resolve: () => void; reject: (err: Error) => void } | null>(null);
  const loadCountRef = useRef(0);
  const onImageLoad = () => {
    loadCountRef.current += 1;
    if (loadCountRef.current >= 2) loadedRef.current?.resolve();
  };

  useImperativeHandle(ref, () => ({
    async capture(wallpaper, language) {
      const loaded = new Promise<void>((resolve, reject) => {
        loadedRef.current = { resolve, reject };
      });
      loadCountRef.current = 0;
      setJob({ wallpaper, language });
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          loaded,
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('image load timed out')), IMAGE_LOAD_TIMEOUT_MS);
          }),
        ]);
        // One more frame so the loaded image is actually drawn before the
        // snapshot is taken.
        await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
        return await captureRef(viewRef, { format: 'jpg', quality: 0.9, result: 'tmpfile' });
      } finally {
        clearTimeout(timer);
        loadedRef.current = null;
        setJob(null);
      }
    },
  }));

  if (!job) return null;
  const { wallpaper, language } = job;
  const aspect = wallpaper.width && wallpaper.height ? wallpaper.height / wallpaper.width : 19.5 / 9;
  const imageWidth = POSTER_WIDTH - 56 * 2;

  const enTitle = wallpaper.title_en;
  const enTeaser = wallpaper.story_en ? storyTeaser(wallpaper.story_en) : null;

  return (
    <View style={styles.offscreen} pointerEvents="none">
      <View ref={viewRef} collapsable={false} style={styles.poster}>
        {/* The same compressed 485px image the app browses with — not the
            original (Kai, 2026-11-10): a sharp copy would only need the strip
            cropped off to be used as a wallpaper, undercutting paid
            originals. */}
        <Image
          source={{ uri: displayImageUrl(wallpaper) }}
          resizeMethod="resize"
          // Android fades a freshly loaded image in over 300ms; the snapshot
          // is taken right after onLoad, so with the fade on it caught the
          // image still half-transparent over the cream background — the
          // "white film" on the first test build.
          fadeDuration={0}
          style={{ width: px(imageWidth), height: px(imageWidth * aspect), borderRadius: px(28) }}
          onLoad={onImageLoad}
          onError={(e) => loadedRef.current?.reject(new Error(e.nativeEvent.error || 'image failed to load'))}
        />

        <View style={styles.info}>
          <View style={styles.texts}>
            {language === 'zh' ? (
              <>
                <Text style={styles.titleCn}>{wallpaper.title_cn}</Text>
                {enTitle && <Text style={styles.titleEnSub}>{enTitle}</Text>}
                <Text style={styles.teaserCn}>{storyTeaser(wallpaper.story_cn)}</Text>
                {enTeaser && <Text style={styles.teaserEnSub}>{enTeaser}</Text>}
              </>
            ) : (
              <>
                <Text style={styles.titleEn}>{enTitle || wallpaper.title_cn}</Text>
                <Text style={styles.teaserEn}>{enTeaser ?? storyTeaser(wallpaper.story_cn)}</Text>
              </>
            )}
          </View>
          <View style={styles.qrColumn}>
            <View style={styles.qrCard}>
              <Image
                source={require('@/assets/images/share-qr.png')}
                fadeDuration={0}
                style={styles.qr}
                onLoad={onImageLoad}
              />
            </View>
            <Text style={[styles.qrCaption, language === 'en' && { fontFamily: Fonts.sans }]}>
              {language === 'zh' ? '扫码下载 Wondelle' : 'Scan to get Wondelle'}
            </Text>
          </View>
        </View>

        <View style={styles.rule} />
        <Text style={styles.brand}>{'Wondelle  ·  Daily Wallpaper  ·  Original Artwork by Elsie&Mi Studio'}</Text>

        {/* Handwritten date watermark (Share_date.md, Kai 2026-11-10): a
            sibling of the image, not inside it, so it can run from the cream
            border across the image's top-left corner. Last child so it draws
            on top. */}
        <Text style={styles.watermark} numberOfLines={1}>Wallpaper of {posterDate(wallpaper.date)}</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // Rendered (so it can be captured) but parked outside the screen.
  offscreen: {
    position: 'absolute',
    left: -px(POSTER_WIDTH) * 2,
    top: 0,
  },
  poster: {
    width: px(POSTER_WIDTH),
    padding: px(56),
    backgroundColor: C.bg,
  },
  info: {
    flexDirection: 'row',
    marginTop: px(52),
    gap: px(40),
  },
  texts: {
    flex: 1,
  },
  // Chinese text: no custom family, so Android uses its own CJK font (the
  // app's Latin fonts have no Chinese glyphs).
  titleCn: {
    fontSize: px(52),
    lineHeight: px(70),
    fontWeight: '600',
    color: C.text,
  },
  titleEnSub: {
    fontFamily: Fonts.serifMedium,
    fontSize: px(32),
    lineHeight: px(44),
    color: C.sub,
    marginBottom: px(22),
  },
  teaserCn: {
    fontSize: px(28),
    lineHeight: px(42),
    color: C.sub,
  },
  teaserEnSub: {
    fontFamily: Fonts.sans,
    fontSize: px(25),
    lineHeight: px(36),
    color: C.sub,
    marginTop: px(4),
  },
  titleEn: {
    fontFamily: Fonts.serifSemiBold,
    fontSize: px(50),
    lineHeight: px(64),
    color: C.text,
    marginBottom: px(22),
  },
  teaserEn: {
    fontFamily: Fonts.sans,
    fontSize: px(28),
    lineHeight: px(40),
    color: C.sub,
  },
  qrColumn: {
    alignItems: 'center',
  },
  qrCard: {
    padding: px(10),
    borderRadius: px(18),
    backgroundColor: '#FFFFFF',
  },
  qr: {
    width: px(236),
    height: px(236),
  },
  qrCaption: {
    marginTop: px(14),
    fontSize: px(22),
    lineHeight: px(30),
    color: C.sub,
  },
  rule: {
    height: px(2),
    backgroundColor: C.rule,
    marginTop: px(40),
  },
  // The whole line in the same weight as "Wondelle" (Kai, 2026-11-10).
  brand: {
    marginTop: px(30),
    textAlign: 'center',
    fontFamily: Fonts.monoMedium,
    fontSize: px(24),
    lineHeight: px(32),
    color: C.accent,
  },
  watermark: {
    position: 'absolute',
    left: px(WM_BASELINE.x - WM_PAD),
    top: px(WM_BASELINE.y - WM_ASCENT - WM_PAD),
    padding: px(WM_PAD),
    fontFamily: Fonts.script,
    fontSize: px(WM_SIZE),
    includeFontPadding: false,
    color: '#E9B66F',
    opacity: 0.92,
    textShadowColor: 'rgba(0, 0, 0, 0.25)',
    textShadowOffset: { width: px(2), height: px(4) },
    textShadowRadius: px(8),
    // Rotate around the start of the baseline.
    transformOrigin: [px(WM_PAD), px(WM_PAD + WM_ASCENT), 0],
    transform: [{ rotate: '-14deg' }],
  },
});
