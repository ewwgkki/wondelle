import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdBanner } from '@/components/ad-banner';
import { MenuButton } from '@/components/menu-button';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { getCachedFavoriteIds } from '@/lib/favorites-cache';
import { displayTitle, useLanguage } from '@/lib/i18n';
import { displayImageUrl, ensureAnonymousSession, queryWithJwtRetry, supabase, type Wallpaper } from '@/lib/supabase';

export default function FavoritesScreen() {
  const { t, language } = useLanguage();
  const [wallpapers, setWallpapers] = useState<Wallpaper[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      setLoading(true);
      (async () => {
        try {
          const session = await ensureAnonymousSession();
          const { data, error } = await queryWithJwtRetry(() =>
            supabase
              .from('favorites')
              .select('wallpapers(*)')
              .eq('user_id', session.user.id)
              .order('created_at', { ascending: false })
          );
          if (error) throw error;
          let items = (data ?? [])
            .map((row) => row.wallpapers as unknown as Wallpaper | null)
            .filter((w): w is Wallpaper => w !== null);

          // Falls back to the local device cache (see favorites-cache.ts)
          // when the server came back empty — covers a freshly-created
          // anonymous session (every logout makes a new one, with nothing
          // of its own yet) that still has favorites cached from earlier on
          // this device. Deliberately not branching on session.user.is_anonymous
          // to decide this — this way it self-heals regardless of whether
          // that flag is reliably set at this point in the session's life.
          if (items.length === 0) {
            const cachedIds = await getCachedFavoriteIds();
            if (cachedIds.length > 0) {
              const { data: cachedWallpapers, error: cacheError } = await queryWithJwtRetry(() =>
                supabase.from('wallpapers').select('*').in('id', cachedIds)
              );
              if (cacheError) throw cacheError;
              items = cachedWallpapers ?? [];
            }
          }
          if (!cancelled) setWallpapers(items);
        } catch (err) {
          if (!cancelled) setError(err instanceof Error ? err.message : String(err));
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ThemedView style={styles.headerRow}>
          <ThemedText type="subtitle" style={styles.heading}>
            {t('favorites')}
          </ThemedText>
          <MenuButton />
        </ThemedView>

        {loading && <ThemedText>Loading…</ThemedText>}
        {error && <ThemedText>Couldn't load favorites: {error}</ThemedText>}
        {!loading && !error && wallpapers.length === 0 && (
          <ThemedText>Nothing favorited yet — tap the heart on a wallpaper to save it here.</ThemedText>
        )}

        <FlatList
          data={wallpapers}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <Link href={`/wallpaper/${item.id}`} asChild>
              <Pressable style={styles.card}>
                <Image source={{ uri: displayImageUrl(item) }} style={styles.thumb} resizeMode="cover" />
                <ThemedText type="small" numberOfLines={1}>
                  {displayTitle(item, language)}
                </ThemedText>
                <ThemedText type="code" themeColor="textSecondary">
                  {item.date}
                </ThemedText>
              </Pressable>
            </Link>
          )}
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
  card: {
    flex: 1,
    gap: Spacing.one,
  },
  thumb: {
    width: '100%',
    aspectRatio: 9 / 19.5,
    borderRadius: Radius.thumb,
  },
});
