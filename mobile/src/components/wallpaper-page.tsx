import { Image, Pressable, StyleSheet } from 'react-native';
import Animated, { useAnimatedScrollHandler, type SharedValue } from 'react-native-reanimated';

import { DownloadIcon, HeartIcon, ShareIcon, ThumbIcon } from '@/components/icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { displayStory, displayTitle, secondaryStory, secondaryTitle, useLanguage } from '@/lib/i18n';
import { displayImageUrl, type Wallpaper } from '@/lib/supabase';

// What the action bar shows for this wallpaper. Every page gets this (the
// neighbors too), so a page sliding in during a swipe already shows its
// real like count and liked/favorited state instead of flipping to them
// right after it lands.
type WallpaperPageStatus = {
  liked: boolean;
  likeCount: number;
  favorited: boolean;
};

type WallpaperPageActions = {
  saving: boolean;
  onToggleLike: () => void;
  onToggleFavorite: () => void;
  onSave: () => void;
  sharing: boolean;
  onShare: () => void;
};

type WallpaperPageProps = {
  wallpaper: Wallpaper | null;
  width: number;
  status: WallpaperPageStatus;
  actions?: WallpaperPageActions;
  // Only passed for the currently-centered page — see the carousel's own
  // comment for why only it needs to report its scroll offset back up.
  scrollY?: SharedValue<number>;
  // Extra bottom padding to keep content clear of a persistent tab bar.
  // 0 (default) for the [id] route, which hides the tab bar entirely;
  // Today passes BottomTabInset + Spacing.three, matching what
  // Archive/Favorites already use for their own scroll content.
  bottomInset?: number;
  // On a day with a set of images: this page's position within the set
  // (0-based index). Renders a "1 / 3" chip on the image and a row of dots
  // under it. Absent for single-image days.
  pager?: { index: number; count: number };
};

/**
 * One page of the wallpaper detail carousel — image, action bar, title,
 * and story. The action bar (like / favorite / download / share, each with a label
 * under its icon — "放法 B" from the 2026-11-10 mockup, chosen over packing
 * the icons next to the title, which squeezed longer titles onto two lines)
 * shows on every page, but only does anything when `actions` is passed,
 * which the carousel only does for the currently-viewed page: the prev/next
 * pages are just a preview riding along with the drag.
 */
export function WallpaperPage({ wallpaper, width, status, actions, scrollY, bottomInset = 0, pager }: WallpaperPageProps) {
  const { t, language } = useLanguage();
  const theme = useTheme();
  // Hook must run unconditionally (before the early return below), even for
  // pages that don't get a scrollY prop — it just no-ops for those.
  const scrollHandler = useAnimatedScrollHandler((event) => {
    if (scrollY) {
      scrollY.value = event.contentOffset.y;
    }
  });

  if (!wallpaper) {
    return <ThemedView style={{ width }} />;
  }

  return (
    <Animated.ScrollView
      style={{ width }}
      contentContainerStyle={[styles.scrollContent, bottomInset ? { paddingBottom: bottomInset } : null]}
      onScroll={scrollHandler}
      scrollEventThrottle={16}>
      <ThemedView style={styles.imageWrapper}>
        <Image
          source={{ uri: displayImageUrl(wallpaper) }}
          style={styles.image}
          resizeMode="cover"
        />
        {pager && (
          <ThemedView style={styles.pagerChip}>
            <ThemedText type="small" style={styles.pagerChipText}>
              {pager.index + 1} / {pager.count}
            </ThemedText>
          </ThemedView>
        )}
      </ThemedView>

      {pager && (
        <ThemedView style={styles.dots}>
          {Array.from({ length: pager.count }, (_, i) => (
            <ThemedView
              key={i}
              style={[
                styles.dot,
                { backgroundColor: i === pager.index ? theme.accent : theme.backgroundSelected },
                i === pager.index && styles.dotActive,
              ]}
            />
          ))}
        </ThemedView>
      )}

      <ThemedView style={styles.actionBar} pointerEvents={actions ? 'auto' : 'none'}>
        <Pressable style={styles.action} onPress={actions?.onToggleLike} hitSlop={8}>
          <ThumbIcon size={24} color={status.liked ? theme.accent : theme.text} filled={status.liked} />
          {/* The count replaces the label once there's at least one like;
              with none, "点赞" says what the button is for. */}
          <ThemedText
            type="small"
            style={[styles.actionLabel, { color: status.liked ? theme.accent : theme.textSecondary }]}>
            {status.likeCount > 0 ? String(status.likeCount) : t('actionLike')}
          </ThemedText>
        </Pressable>
        <Pressable style={styles.action} onPress={actions?.onToggleFavorite} hitSlop={8}>
          <HeartIcon size={24} color={status.favorited ? theme.accentSecondary : theme.text} filled={status.favorited} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.actionLabel}>
            {t('actionFavorite')}
          </ThemedText>
        </Pressable>
        <Pressable style={styles.action} onPress={actions?.onSave} disabled={actions?.saving} hitSlop={8}>
          <DownloadIcon size={24} color={theme.text} opacity={actions?.saving ? 0.4 : 1} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.actionLabel}>
            {t('actionDownload')}
          </ThemedText>
        </Pressable>
        <Pressable style={styles.action} onPress={actions?.onShare} disabled={actions?.sharing} hitSlop={8}>
          <ShareIcon size={24} color={theme.text} opacity={actions?.sharing ? 0.4 : 1} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.actionLabel}>
            {t('actionShare')}
          </ThemedText>
        </Pressable>
      </ThemedView>

      <ThemedView style={styles.body}>
        <ThemedText type="title" style={styles.title}>
          {displayTitle(wallpaper, language)}
        </ThemedText>
        {secondaryTitle(wallpaper, language) && (
          <ThemedText themeColor="textSecondary">{secondaryTitle(wallpaper, language)}</ThemedText>
        )}
        <ThemedText themeColor="textSecondary" type="code">
          {wallpaper.date}
        </ThemedText>
        <ThemedText style={styles.story}>{displayStory(wallpaper, language)}</ThemedText>
        {secondaryStory(wallpaper, language) && (
          <ThemedText style={styles.story} themeColor="textSecondary">
            {secondaryStory(wallpaper, language)}
          </ThemedText>
        )}
      </ThemedView>
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    gap: Spacing.three,
  },
  imageWrapper: {
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  // 90%、居中——比整页内容区窄一点，让壁纸显得稍微小一点（宽高比不变，
  // 没有裁切、清晰度不变，只是渲染尺寸变小），滑到底部要看完整张图/点赞收藏
  // 按钮需要往下拉的距离也跟着变短。在 Today 页最明显：header 行 + 常驻
  // 底部 tab bar 让可视区本来就比"往日"详情页（整屏、没有 tab bar）更小。
  // WallpaperDetailView 的 imageAreaHeight 算的是同一个比例，两边要保持一致。
  image: {
    width: '90%',
    alignSelf: 'center',
    aspectRatio: 9 / 19.5,
    borderRadius: Radius.image,
  },
  // Sits over the image's top-right corner. The image is 90% wide and
  // centered inside imageWrapper's padding, so its right edge is 5% of the
  // wrapper's content width in from the padding.
  pagerChip: {
    position: 'absolute',
    top: Spacing.three + Spacing.three,
    right: '7%',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
    backgroundColor: 'rgba(32, 36, 31, 0.55)',
  },
  pagerChipText: {
    color: '#FAF6EC',
    fontSize: 12,
    lineHeight: 16,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.two,
    marginTop: -Spacing.one,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  dotActive: {
    width: 18,
  },
  body: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.three,
  },
  title: {
    fontSize: 28,
    lineHeight: 34,
  },
  // Lined up under the image, which is 90% wide — the same 5% inset on each
  // side keeps the bar's outer buttons under the image's edges.
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginHorizontal: '5%',
    paddingHorizontal: Spacing.four,
  },
  action: {
    alignItems: 'center',
    gap: 2,
    minWidth: 56,
  },
  actionLabel: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  story: {
    marginTop: Spacing.two,
  },
});
