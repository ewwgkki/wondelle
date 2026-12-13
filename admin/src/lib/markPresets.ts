// 印记（签名/印章）预设，从 scripts/mark-editor.html 搬过来的同一份数据——
// 素材图原先是内嵌 base64（离线单文件工具需要），这里改成引用 admin/public/marks/
// 下的真实文件，走 Vite 的静态资源路径，不用把几 MB 的 base64 塞进 bundle。
export type MarkCategory = "signature" | "stamp";

export type MarkPreset = {
  key: string;
  category: MarkCategory;
  label: string;
  src: string;
  defaultColor: string;
  defaultScale: number;
  defaultOpacity: number;
};

export const MARK_PRESETS: Record<string, MarkPreset> = {
  "sig-white": {
    key: "sig-white",
    category: "signature",
    label: "白色",
    src: "/marks/signature-white.png",
    defaultColor: "#ffffff",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-dark": {
    key: "sig-dark",
    category: "signature",
    label: "深色",
    src: "/marks/signature-darkink.png",
    defaultColor: "#2b2320",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-plain-sage": {
    key: "sig-plain-sage",
    category: "signature",
    label: "素雅绿",
    src: "/marks/signature-sage.png",
    defaultColor: "#5b6b52",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-pixel": {
    key: "sig-pixel",
    category: "signature",
    label: "像素码",
    src: "/marks/signature-pixel.png",
    defaultColor: "#1c2431",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-cat": {
    key: "sig-cat",
    category: "signature",
    label: "猫爪",
    src: "/marks/signature-cat.png",
    defaultColor: "#3d2b1f",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-gold": {
    key: "sig-gold",
    category: "signature",
    label: "金色",
    src: "/marks/signature-gold.png",
    defaultColor: "#b8892f",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-heart": {
    key: "sig-heart",
    category: "signature",
    label: "爱心",
    src: "/marks/signature-heart.png",
    defaultColor: "#4a3226",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "sig-blush": {
    key: "sig-blush",
    category: "signature",
    label: "粉彩",
    src: "/marks/signature-blush.png",
    defaultColor: "#6b4a38",
    defaultScale: 30,
    defaultOpacity: 78,
  },
  "stamp-circle": {
    key: "stamp-circle",
    category: "stamp",
    label: "圆形",
    src: "/marks/stamp-circle.svg",
    defaultColor: "#b3241f",
    defaultScale: 6.6,
    defaultOpacity: 85,
  },
  "stamp-oval": {
    key: "stamp-oval",
    category: "stamp",
    label: "椭圆",
    src: "/marks/stamp-oval.svg",
    defaultColor: "#b3241f",
    defaultScale: 6.6,
    defaultOpacity: 85,
  },
};

export const SIGNATURE_PRESET_KEYS = Object.values(MARK_PRESETS)
  .filter((p) => p.category === "signature")
  .map((p) => p.key);

export const STAMP_PRESET_KEYS = Object.values(MARK_PRESETS)
  .filter((p) => p.category === "stamp")
  .map((p) => p.key);
