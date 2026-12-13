export function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    if (typeof obj.message === "string") return obj.message;
    try {
      return JSON.stringify(err);
    } catch {
      // fall through
    }
  }
  return String(err);
}

export function friendlyPublishError(message: string): string {
  return /duplicate key|already exists|23505/i.test(message)
    ? `这一天的排序号撞车了（一天可以发多张，序号本该由数据库自动分配）。确认 Supabase 里已经跑过 supabase/multi_wallpaper_per_day.sql，然后重试。（原始错误：${message}）`
    : message;
}
