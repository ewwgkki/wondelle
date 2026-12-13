import { supabase } from "../supabase";

// 跟 scripts/backup-wallpapers.mjs 查的是同一张表、拼的是同一个结构——
// 这个是后台"导出备份"按钮用的浏览器端版本，不用起 Node 脚本。两份保持
// 字段一致，以后两边都要改的话记得一起改。
export async function fetchWallpapersBackup() {
  const { data: categories, error: catError } = await supabase.from("categories").select("id, name");
  if (catError) throw new Error(catError.message);
  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  const { data: wallpapers, error } = await supabase
    .from("wallpapers")
    .select("*")
    .order("date", { ascending: true })
    .order("day_order", { ascending: true });
  if (error) throw new Error(error.message);

  return wallpapers.map((w) => ({
    date: w.date,
    day_order: w.day_order,
    theme: w.theme,
    category: categoryNameById.get(w.category_id) ?? null,
    title_cn: w.title_cn,
    title_en: w.title_en,
    story_cn: w.story_cn,
    story_en: w.story_en,
    tags: w.tags,
    image_url: w.image_url,
    compressed_url: w.compressed_url ?? null,
    preview_url: w.preview_url ?? null,
    width: w.width,
    height: w.height,
    generation_method: w.generation_method,
    id: w.id,
    created_at: w.created_at,
  }));
}

// File System Access API——不在 TS 默认的 DOM lib 类型里，手写一个只覆盖
// 用到的这一小块。只有 Chrome/Edge 这类 Chromium 内核浏览器支持，Safari/
// Firefox 没有，所以下面用 "in window" 做特性检测，不支持就退回老的
// <a download> 方式（存到浏览器默认下载目录，不会弹路径选择框）。
type SaveFilePickerOptions = {
  suggestedName?: string;
  types?: { description?: string; accept: Record<string, string[]> }[];
};
type FileSystemWritable = { write: (data: BlobPart) => Promise<void>; close: () => Promise<void> };
type FileSystemFileHandleLike = { createWritable: () => Promise<FileSystemWritable> };
declare global {
  interface Window {
    showSaveFilePicker?: (options?: SaveFilePickerOptions) => Promise<FileSystemFileHandleLike>;
  }
}

export async function downloadWallpapersBackup() {
  const backup = await fetchWallpapersBackup();
  const today = new Date();
  const dateStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
    today.getDate(),
  ).padStart(2, "0")}`;
  const filename = `wallpapers-backup-${dateStr}.json`;
  const json = JSON.stringify(backup, null, 2);

  if (window.showSaveFilePicker) {
    let handle: FileSystemFileHandleLike;
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: filename,
        types: [{ description: "JSON", accept: { "application/json": [".json"] } }],
      });
    } catch (err) {
      // 用户自己点了取消——不是失败，调用方不用弹错误提示。
      if (err instanceof DOMException && err.name === "AbortError") return null;
      throw err;
    }
    const writable = await handle.createWritable();
    await writable.write(json);
    await writable.close();
    return backup.length;
  }

  // 退回方案：浏览器不支持选路径时，照旧触发下载（存到默认下载目录）。
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);

  return backup.length;
}
