import { supabase } from "../supabase";

export type CompressionSettings = {
  displayJpegQuality: number; // 1-100, 免费下载 compressed_url 用
  previewJpegQuality: number; // 1-100, 浏览用 preview_url 用
};

// 跟 compressImage.ts 以前写死的常量、scripts/ 下几个发布/回填脚本的默认值
// 保持一致——compression_settings 表/这行数据要是读不到（表还没建、被清空、
// 网络失败），退回这两个值，不让上传流程直接崩掉。
export const DEFAULT_COMPRESSION_SETTINGS: CompressionSettings = {
  displayJpegQuality: 34,
  previewJpegQuality: 56,
};

export async function fetchCompressionSettings(): Promise<CompressionSettings> {
  const { data, error } = await supabase
    .from("compression_settings")
    .select("display_jpeg_quality, preview_jpeg_quality")
    .eq("id", true)
    .maybeSingle();
  if (error || !data) return DEFAULT_COMPRESSION_SETTINGS;
  return {
    displayJpegQuality: data.display_jpeg_quality,
    previewJpegQuality: data.preview_jpeg_quality,
  };
}

export async function updateCompressionSettings(settings: CompressionSettings): Promise<void> {
  const { error } = await supabase
    .from("compression_settings")
    .update({
      display_jpeg_quality: settings.displayJpegQuality,
      preview_jpeg_quality: settings.previewJpegQuality,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) throw new Error(error.message);
}
