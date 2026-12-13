// Local (device timezone) date as YYYY-MM-DD, for comparing against the
// `date` column in `wallpapers`. Deliberately NOT `toISOString().slice(0, 10)`,
// which is UTC and rolls the day over at the wrong local time for anyone
// west of UTC (e.g. new content would appear hours before local midnight).
export function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
