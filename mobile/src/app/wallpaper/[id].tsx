import { useLocalSearchParams, useRouter } from 'expo-router';

import { WallpaperDetailView } from '@/components/wallpaper-detail-view';

// Keyed by id, not date: one day can have more than one wallpaper.
export default function WallpaperDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  if (!id) return null;
  return <WallpaperDetailView initialId={id} onWallpaperChange={(next) => router.setParams({ id: next })} />;
}
