import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'wondelle-local-favorites';

/**
 * A per-device favorites cache, independent of which Supabase user id
 * happens to be active. An anonymous session gets replaced with a
 * brand-new random one every time someone logs out, so favorites tied to
 * "whichever anonymous user_id was active at the time" get orphaned across
 * repeated login/logout cycles on the same device — this cache is what
 * actually survives all of that. The Favorites screen reads from it while
 * anonymous, and logging into an account merges it into that account.
 */
export async function getCachedFavoriteIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function setCachedFavoriteIds(ids: string[]) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(ids)).catch(() => {});
}

export async function addCachedFavorite(wallpaperId: string) {
  const ids = await getCachedFavoriteIds();
  if (!ids.includes(wallpaperId)) {
    await setCachedFavoriteIds([...ids, wallpaperId]);
  }
}

export async function removeCachedFavorite(wallpaperId: string) {
  const ids = await getCachedFavoriteIds();
  await setCachedFavoriteIds(ids.filter((id) => id !== wallpaperId));
}

/** Wipes this device's favorites cache — used when an account is deleted. */
export async function clearCachedFavorites() {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
}
