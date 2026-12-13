import { useEffect, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MenuButton } from '@/components/menu-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WallpaperDetailView } from '@/components/wallpaper-detail-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { getTodayLocalDate } from '@/lib/date';
import { queryWithJwtRetry, supabase, type Wallpaper } from '@/lib/supabase';

export default function HomeScreen() {
  // Every wallpaper on the most recent published day, in day_order —
  // usually just one, sometimes more (see supabase/multi_wallpaper_per_day.sql).
  const [dayItems, setDayItems] = useState<Wallpaper[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function fetchToday() {
      const today = getTodayLocalDate();
      const latest = await queryWithJwtRetry(() =>
        supabase
          .from('wallpapers')
          .select('date')
          .lte('date', today)
          .order('date', { ascending: false })
          .limit(1)
          .maybeSingle()
      );
      if (cancelled) return;
      if (latest.error || !latest.data) {
        if (latest.error) setError(latest.error.message);
        else setDayItems([]);
        setLoading(false);
        return;
      }
      const day = await queryWithJwtRetry(() =>
        supabase
          .from('wallpapers')
          .select('*')
          .eq('date', latest.data!.date)
          .order('day_order', { ascending: true })
      );
      if (cancelled) return;
      if (day.error) setError(day.error.message);
      else {
        setError(null);
        setDayItems((day.data ?? []) as Wallpaper[]);
      }
      setLoading(false);
    }

    fetchToday();

    // The Today tab normally stays mounted for as long as the app is
    // installed — this effect's mount only runs once at cold start.
    // Without this listener, a device that never force-quits the app (just
    // leaves it backgrounded overnight) keeps resolving yesterday's date
    // indefinitely after midnight, since nothing ever re-runs the query.
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') fetchToday();
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  const header = (
    <ThemedView style={styles.headerRow}>
      <MenuButton />
    </ThemedView>
  );

  if (loading || error || dayItems.length === 0) {
    return (
      <ThemedView style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
          {header}
          {loading && <ThemedText type="title" style={styles.centeredMessage}>Loading…</ThemedText>}
          {error && (
            <ThemedView type="backgroundElement" style={styles.stepContainer}>
              <ThemedText type="title">Couldn't reach Supabase</ThemedText>
              <ThemedText>{error}</ThemedText>
            </ThemedView>
          )}
          {!loading && !error && dayItems.length === 0 && (
            <ThemedView type="backgroundElement" style={styles.stepContainer}>
              <ThemedText type="title">Connected — no content yet</ThemedText>
              <ThemedText>The `wallpapers` table is empty. Add one row to see it here.</ThemedText>
            </ThemedView>
          )}
        </SafeAreaView>
      </ThemedView>
    );
  }

  return (
    <WallpaperDetailView
      // Remounts when the day changes, or when a wallpaper is added to /
      // removed from / reordered within today — the view seeds itself once
      // on mount (see its own comment), so new props alone wouldn't show.
      key={dayItems.map((w) => w.id).join(',')}
      dayItems={dayItems}
      header={header}
      contentBottomInset={BottomTabInset + Spacing.three}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    flexDirection: 'row',
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.two,
  },
  centeredMessage: {
    textAlign: 'center',
    marginTop: Spacing.four,
  },
  stepContainer: {
    gap: Spacing.three,
    alignSelf: 'stretch',
    marginHorizontal: Spacing.four,
    marginTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.four,
    borderRadius: Spacing.four,
  },
});
