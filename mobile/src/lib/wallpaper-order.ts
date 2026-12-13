import { getTodayLocalDate } from './date';
import { queryWithJwtRetry, supabase, type Wallpaper } from './supabase';

/**
 * One day can carry more than one wallpaper (see
 * supabase/multi_wallpaper_per_day.sql). Every list in the app — Archive,
 * the detail screen's left/right swipe, Today's within-day swipe — walks
 * the same order: newest date first, and within one day by day_order
 * ascending (#1 first). "Older" means one step further down that list,
 * which is what a left swipe reveals; "newer" is one step back up.
 *
 * Within a day that makes #2 "older" than #1, which looks backwards
 * chronologically but is what keeps the gestures consistent: on Today a
 * left swipe goes from #1 to #2, and in the detail screen a left swipe from
 * #1 goes to #2 and only then on to the previous day.
 */
export async function fetchOlderWallpaper(from: Wallpaper): Promise<Wallpaper | null> {
  const { data } = await queryWithJwtRetry(() =>
    supabase
      .from('wallpapers')
      .select('*')
      .or(`date.lt.${from.date},and(date.eq.${from.date},day_order.gt.${from.day_order})`)
      .order('date', { ascending: false })
      .order('day_order', { ascending: true })
      .limit(1)
      .maybeSingle<Wallpaper>()
  );
  return data ?? null;
}

export async function fetchNewerWallpaper(from: Wallpaper): Promise<Wallpaper | null> {
  const today = getTodayLocalDate();
  const { data } = await queryWithJwtRetry(() =>
    supabase
      .from('wallpapers')
      .select('*')
      .or(`date.gt.${from.date},and(date.eq.${from.date},day_order.lt.${from.day_order})`)
      .lte('date', today)
      .order('date', { ascending: true })
      .order('day_order', { ascending: false })
      .limit(1)
      .maybeSingle<Wallpaper>()
  );
  return data ?? null;
}

/**
 * One day = one story with one or more images (a "set"), stored as one row
 * per image sharing the same title/story. Groups rows that are already in
 * the order above into one entry per day, keeping each day's images in
 * day_order. Archive shows one card per entry.
 */
export function groupByDay<T extends Pick<Wallpaper, 'date'>>(items: T[]): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last[0].date === item.date) last.push(item);
    else groups.push([item]);
  }
  return groups;
}

/** Ids of every wallpaper on one day, in day_order — the detail screen's "1 / 3" pager. */
export async function fetchDayIds(date: string): Promise<string[]> {
  const { data } = await queryWithJwtRetry(() =>
    supabase.from('wallpapers').select('id').eq('date', date).order('day_order', { ascending: true })
  );
  return (data ?? []).map((row) => row.id as string);
}
