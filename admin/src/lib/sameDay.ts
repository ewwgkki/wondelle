import { useEffect, useState } from "react";
import { supabase } from "../supabase";

// 选中的日期上已经有几张壁纸。一天只能发一组（共用一个故事的一组图），
// 所以上传新的一组、或者把一组改到别的日期时，目标日期必须是空的——表单
// 用这个数提前拦下来，不用等提交了才发现。date 传空字符串时返回 null。
export function useSameDayCount(date: string): number | null {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    if (!date) {
      setCount(null);
      return;
    }
    let cancelled = false;
    supabase
      .from("wallpapers")
      .select("id", { count: "exact", head: true })
      .eq("date", date)
      .then(({ count: c, error }) => {
        if (!cancelled) setCount(error ? null : (c ?? 0));
      });
    return () => {
      cancelled = true;
    };
  }, [date]);

  return count;
}
