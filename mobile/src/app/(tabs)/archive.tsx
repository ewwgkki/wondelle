import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, FlatList, Image, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdBanner } from '@/components/ad-banner';
import { MenuButton } from '@/components/menu-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getTodayLocalDate } from '@/lib/date';
import { displayTitle, useLanguage } from '@/lib/i18n';
import { displayImageUrl, queryWithJwtRetry, supabase, type Wallpaper } from '@/lib/supabase';
import { groupByDay } from '@/lib/wallpaper-order';

export default function ArchiveScreen() {
  const { t, language } = useLanguage();
  const theme = useTheme();
  const [wallpapers, setWallpapers] = useState<Wallpaper[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    function fetchArchive() {
      const today = getTodayLocalDate();
      queryWithJwtRetry(() =>
        supabase
          .from('wallpapers')
          .select('*')
          .lte('date', today)
          .order('date', { ascending: false })
          .order('day_order', { ascending: true })
      ).then(({ data, error }) => {
        if (cancelled) return;
        if (error) setError(error.message);
        else setWallpapers(data ?? []);
        setLoading(false);
      });
    }

    fetchArchive();

    // Same reasoning as the Today tab: this screen normally stays mounted
    // for as long as the app does, so a device that never force-quits (just
    // backgrounds the app overnight) would otherwise keep showing a list
    // missing the newest day indefinitely after midnight.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') fetchArchive();
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  // One card per day: a day with a set of images shows its first one, with
  // a "3" badge and two offset layers peeking out above it so it reads as
  // a stack. Tapping opens the first image; the rest are a swipe away.
  const days = groupByDay(wallpapers);

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ThemedView style={styles.headerRow}>
          <ThemedText type="subtitle" style={styles.heading}>
            {t('archive')}
          </ThemedText>
          <MenuButton />
        </ThemedView>

        {loading && <ThemedText>Loading…</ThemedText>}
        {error && <ThemedText>Couldn't load archive: {error}</ThemedText>}
        {!loading && !error && wallpapers.length === 0 && (
          <ThemedText>No content published yet.</ThemedText>
        )}

        <FlatList
          data={days}
          keyExtractor={(day) => day[0].id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          renderItem={({ item: day }) => {
            const item = day[0];
            const isSet = day.length > 1;
            return (
              <Link href={`/wallpaper/${item.id}`} asChild>
                {/* Must be a single style object, not an array: expo-router's
                    <Link asChild> Slot merges child styles by spreading them, so
                    an array is silently dropped in release builds (dev throws).
                    That dropped flex: 1 once and blew every card up to full
                    width, pushing the second column off-screen. */}
                <Pressable style={styles.card}>
                  {isSet && (
                    <>
                      <ThemedView style={[styles.stackLayerBack, { backgroundColor: theme.backgroundSelected }]} />
                      <ThemedView style={[styles.stackLayerFront, { backgroundColor: theme.backgroundElement }]} />
                    </>
                  )}
                  <ThemedView style={styles.thumbWrap}>
                    <Image source={{ uri: displayImageUrl(item) }} style={styles.thumb} resizeMode="cover" />
                    {isSet && (
                      <ThemedView style={styles.countBadge}>
                        <ThemedText type="small" style={styles.countBadgeText}>
                          {t('setCountBadge').replace('{count}', String(day.length))}
                        </ThemedText>
                      </ThemedView>
                    )}
                  </ThemedView>
                  <ThemedText type="small" numberOfLines={1}>
                    {displayTitle(item, language)}
                  </ThemedText>
                  <ThemedText type="code" themeColor="textSecondary">
                    {item.date}
                  </ThemedText>
                </Pressable>
              </Link>
            );
          }}
        />
        <AdBanner />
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
    paddingHorizontal: Spacing.three,
  },
  heading: {
    paddingVertical: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  list: {
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
  },
  row: {
    gap: Spacing.three,
  },
  // position: relative anchors a set's stack layers (RN's default, stated
  // so the layers' intent is clear).
  card: {
    flex: 1,
    gap: Spacing.one,
    position: 'relative',
  },
  thumb: {
    width: '100%',
    aspectRatio: 9 / 19.5,
    borderRadius: Radius.thumb,
  },
  thumbWrap: {
    position: 'relative',
    backgroundColor: 'transparent',
  },
  stackLayerBack: {
    position: 'absolute',
    top: -8,
    left: '14%',
    right: '14%',
    height: 24,
    borderRadius: Radius.thumb,
  },
  stackLayerFront: {
    position: 'absolute',
    top: -4,
    left: '7%',
    right: '7%',
    height: 24,
    borderRadius: Radius.thumb,
  },
  countBadge: {
    position: 'absolute',
    top: Spacing.two,
    right: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: 999,
    backgroundColor: 'rgba(32, 36, 31, 0.6)',
  },
  countBadgeText: {
    color: '#FAF6EC',
    fontSize: 12,
    lineHeight: 16,
  },
});
