const DRAFT_KEY = "little-wonder-admin-draft";

export type UploadDraft = {
  date: string;
  theme: string;
  category_id: string;
  title_cn: string;
  title_en: string;
  story_cn: string;
  story_en: string;
  tags: string;
};

export const emptyDraft: UploadDraft = {
  date: "",
  theme: "",
  category_id: "",
  title_cn: "",
  title_en: "",
  story_cn: "",
  story_en: "",
  tags: "",
};

export function saveDraft(draft: UploadDraft) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export function restoreDraft(): Partial<UploadDraft> | null {
  const raw = localStorage.getItem(DRAFT_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Partial<UploadDraft>;
  } catch {
    return null;
  }
}

export function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}
