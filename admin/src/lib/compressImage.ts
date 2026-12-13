// 浏览/免费下载用的压缩版规格：缩小到 485px 宽。除了省流量、让详情页滑动
// 解码更快，2026-09-17 起这个压缩程度是刻意选的——要跟原图有肉眼可见的
// 清晰度差距，让付费解锁原图这件事有实际价值（不能压缩到"看不出差别"）。
// 浏览器里没有 sharp（那是 Node 专用库），用浏览器自带的 Canvas API 现场
// 压缩即可，不需要额外依赖。
//
// 两档的 JPEG 质量不再写死在这里——2026-10-02 起改成后台可调
// （compression_settings 表，见 ../lib/compressionSettings.ts），
// compressImage()/compressPreviewImage() 改为接收质量参数（0-1，Canvas
// toBlob 的格式），调用方负责读设置、换算成 0-1 再传进来。
const DISPLAY_MAX_WIDTH = 485;

export function compressedFileNameFor(storageFileName: string): string {
  const dot = storageFileName.lastIndexOf(".");
  const base = dot === -1 ? storageFileName : storageFileName.slice(0, dot);
  return `${base}-display.jpg`;
}

export function previewFileNameFor(storageFileName: string): string {
  const dot = storageFileName.lastIndexOf(".");
  const base = dot === -1 ? storageFileName : storageFileName.slice(0, dot);
  return `${base}-preview.jpg`;
}

function compressImageAt(file: File, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, DISPLAY_MAX_WIDTH / img.naturalWidth);
      const width = Math.round(img.naturalWidth * scale);
      const height = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("这个浏览器不支持 Canvas，没法在本地压缩图片"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error("图片压缩失败"));
        },
        "image/jpeg",
        quality,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片读取失败"));
    };
    img.src = url;
  });
}

export function compressImage(file: File, quality: number): Promise<Blob> {
  return compressImageAt(file, quality);
}

export function compressPreviewImage(file: File, quality: number): Promise<Blob> {
  return compressImageAt(file, quality);
}

export function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("图片读取失败"));
    };
    img.src = url;
  });
}
