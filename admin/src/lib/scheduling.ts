import { supabase } from "../supabase";

// 本地（浏览器时区）日期，不是 toISOString().slice(0, 10)——那个是 UTC，
// 对 UTC 以西的时区（比如 Kai 在的美东）会把日期提前算错一天，跟
// mobile/src/lib/date.ts 的 getTodayLocalDate() 是同一个坑、同一个修法。
function toDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// 找出从今天开始第一个还没有排壁纸的日期（拖拽排序会互换日期，留空档的情况
// 时有发生），给"上传新内容"表单当默认日期用，省得每次都要手动挑一个没被
// 占用的日期再提交、撞了唯一约束才发现。找不着就直接留空，交回给用户自己选。
export async function findFirstAvailableDate(): Promise<string | null> {
  const today = new Date();
  const todayKey = toDateKey(today);

  const { data, error } = await supabase.from("wallpapers").select("date").gte("date", todayKey);
  if (error) throw new Error(error.message);

  const taken = new Set((data ?? []).map((row) => row.date as string));

  const cursor = new Date(today);
  const MAX_DAYS_AHEAD = 3650;
  for (let i = 0; i < MAX_DAYS_AHEAD; i++) {
    const key = toDateKey(cursor);
    if (!taken.has(key)) return key;
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}
