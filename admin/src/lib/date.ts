// 本地（浏览器时区）日期，格式 YYYY-MM-DD，用来跟 wallpapers.date 比较。
// 故意不用 toISOString().slice(0, 10)（那是 UTC），跟 mobile/src/lib/date.ts
// 的 getTodayLocalDate() 是同一个逻辑——确保"今天"在后台和 App 里判断一致。
export function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}
