// Pre-submit checklist covering image quality (CLAUDE.md's hard rules:
// no burned-in text, portrait ratio, top breathing room, signature) and
// content moderation (Kai reviews manually — see task.md, 2026-09-12 — so
// this is a forced reminder, not automated detection).
export const CHECKLIST_ITEMS = [
  { key: "noTextBurnedIn", label: "图片里没有烧进文字（标题/故事文字），只有说好的品牌签名/印章" },
  { key: "noAiArtifacts", label: "没有明显的 AI 瑕疵（手/脸/肢体错误等）" },
  { key: "portraitRatio", label: "竖版比例正确（9:19.5 左右），没有黑边" },
  { key: "topSpace", label: "顶部留了状态栏呼吸空间，没有把主体顶到最上沿" },
  { key: "signatureComposited", label: "Elsie & Mi 签名/印章已经合成好" },
  { key: "moderationPassed", label: "已经看过一遍：没有 NSFW / 暴力 / 政治 / 商标冲突内容" },
] as const;

export type ChecklistKey = (typeof CHECKLIST_ITEMS)[number]["key"];
export type ChecklistState = Record<ChecklistKey, boolean>;

export function emptyChecklist(): ChecklistState {
  return Object.fromEntries(CHECKLIST_ITEMS.map((item) => [item.key, false])) as ChecklistState;
}

export function isChecklistComplete(state: ChecklistState): boolean {
  return CHECKLIST_ITEMS.every((item) => state[item.key]);
}
