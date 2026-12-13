import { supabase } from "../supabase";
import {
  compressImage,
  compressedFileNameFor,
  compressPreviewImage,
  previewFileNameFor,
  readImageDimensions,
} from "./compressImage";
import type { CompressionSettings } from "./compressionSettings";
import { storagePathFromPublicUrl } from "./storagePath";

export type UploadedImage = {
  image_url: string;
  compressed_url: string;
  preview_url: string;
  width: number;
  height: number;
};

// 上传一张图的三份文件（原图 + 压缩版 + 预览版），返回要写进 wallpapers 行的
// 那几个字段。上传页和编辑页（替换某张、往一组里加图）都走这一个函数。
//
// 存储路径用"这一行自己的 id + 上传时间戳"，不能用日期：拖拽排序会改
// 日期，用日期拼路径会把另一条的图覆盖掉。时间戳保证每次上传都是新路径，
// 顺带避开 CDN 缓存旧图。
export async function uploadWallpaperImage(
  file: File,
  wallpaperId: string,
  settings: CompressionSettings,
  errorPrefixes: { image: string; compressed: string; preview: string },
): Promise<UploadedImage> {
  const { width, height } = await readImageDimensions(file);
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "png";
  const path = `${wallpaperId}-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("wallpapers")
    .upload(path, file, { upsert: true, contentType: file.type });
  if (uploadError) throw new Error(`${errorPrefixes.image}${uploadError.message}`);
  const image_url = supabase.storage.from("wallpapers").getPublicUrl(path).data.publicUrl;

  const compressedBlob = await compressImage(file, settings.displayJpegQuality / 100);
  const compressedPath = compressedFileNameFor(path);
  const { error: compressedError } = await supabase.storage
    .from("wallpapers")
    .upload(compressedPath, compressedBlob, { upsert: true, contentType: "image/jpeg" });
  if (compressedError) throw new Error(`${errorPrefixes.compressed}${compressedError.message}`);
  const compressed_url = supabase.storage.from("wallpapers").getPublicUrl(compressedPath).data.publicUrl;

  const previewBlob = await compressPreviewImage(file, settings.previewJpegQuality / 100);
  const previewPath = previewFileNameFor(path);
  const { error: previewError } = await supabase.storage
    .from("wallpapers")
    .upload(previewPath, previewBlob, { upsert: true, contentType: "image/jpeg" });
  if (previewError) throw new Error(`${errorPrefixes.preview}${previewError.message}`);
  const preview_url = supabase.storage.from("wallpapers").getPublicUrl(previewPath).data.publicUrl;

  return { image_url, compressed_url, preview_url, width, height };
}

// 删掉一行不再用的三份图片文件。尽力而为：主操作（保存/删除）已经成功了，
// 清理失败不应该让人以为保存失败。
export async function removeWallpaperFiles(
  urls: (string | null | undefined)[],
): Promise<void> {
  const paths = urls
    .filter((url): url is string => !!url)
    .map(storagePathFromPublicUrl)
    .filter((path): path is string => !!path);
  if (paths.length === 0) return;
  await supabase.storage.from("wallpapers").remove(paths).then(
    () => {},
    () => {},
  );
}
