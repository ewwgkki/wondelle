import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { PublishChecklist } from "../components/PublishChecklist";
import { ImageSeriesEditor, imageFromFile, type SeriesImage } from "../components/ImageSeriesEditor";
import { fetchCategories } from "../lib/categories";
import type { Category } from "../supabase";
import { uploadWallpaperImage } from "../lib/wallpaperImage";
import { emptyChecklist, isChecklistComplete } from "../lib/checklist";
import { extractErrorMessage, friendlyPublishError } from "../lib/errors";
import { emptyDraft, saveDraft, restoreDraft, clearDraft, type UploadDraft } from "../lib/draft";
import { randomId } from "../lib/uuid";
import { findFirstAvailableDate } from "../lib/scheduling";
import { useSameDayCount } from "../lib/sameDay";
import {
  fetchCompressionSettings,
  DEFAULT_COMPRESSION_SETTINGS,
  type CompressionSettings,
} from "../lib/compressionSettings";
import { useLanguage } from "../lib/i18n";

function parseTags(raw: string): string[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.split(",").map((t) => t.trim()).filter(Boolean);
}

export function UploadPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [draft, setDraft] = useState<UploadDraft>(emptyDraft);
  // 这一组的图，按顺序；第一张是今日页默认显示的那张。
  const [images, setImages] = useState<SeriesImage[]>([]);
  const [checklist, setChecklist] = useState(emptyChecklist());
  const [status, setStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // 压缩质量现在是后台可调的（压缩设置页），这里只是读一份当前值来用；
  // 读不到就退回代码里的默认值，不让上传流程因为这张设置表卡住。
  const [compressionSettings, setCompressionSettings] = useState<CompressionSettings>(DEFAULT_COMPRESSION_SETTINGS);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch((err) => setCategoriesError(extractErrorMessage(err)));
    fetchCompressionSettings().then(setCompressionSettings);
    const restored = restoreDraft();
    if (restored) {
      // 日期字段故意不从草稿里恢复——草稿存的日期只是"上次自动算出来的
      // 那一天"，新内容一发布就过时了，之前的版本会把这个过时日期原样恢复
      // 回来（也可能是空字符串），显示出跟实际排期对不上、甚至完全空白的
      // 日期。日期永远强制用下面刚查出来的"当前真正第一个可用日期"，其他
      // 字段（标题/故事等）还是照常恢复未提交的草稿。
      const { date: _staleDraftDate, ...restoredWithoutDate } = restored;
      setDraft((d) => ({ ...d, ...restoredWithoutDate }));
    }
    findFirstAvailableDate()
      .then((date) => {
        if (date) setDraft((d) => ({ ...d, date }));
      })
      .catch(() => {
        // 查询失败就留空，走回手动选日期的老路，不打断上传流程
      });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    saveDraft(draft);
  }, [draft]);

  // 可以一次选多张，也可以分几次选——每次选的都追加到这一组末尾。
  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (selected.length === 0) return;
    setImages((prev) => [...prev, ...selected.map(imageFromFile)]);
    // New files mean the checklist's answers no longer cover everything —
    // force a re-confirmation rather than silently carrying stale checkmarks over.
    setChecklist(emptyChecklist());
    setToast(tf("imagesImportedToast", selected.length));
  }

  function update<K extends keyof UploadDraft>(key: K, value: UploadDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus(null);
    setSubmitting(true);
    try {
      if (images.length === 0) throw new Error(t("pickImageError"));
      if (!draft.date) throw new Error(t("pickDateError"));
      if (sameDayCount) throw new Error(t("dateTakenError"));
      if (!draft.category_id) throw new Error(t("pickCategoryError"));
      if (!isChecklistComplete(checklist)) {
        document.querySelector(".checklist")?.scrollIntoView({ behavior: "smooth", block: "center" });
        throw new Error(t("checklistRequiredError"));
      }

      // 先把每张图都传完，最后一次 insert 写入整组——数据库这一步是原子的，
      // 不会出现"一组只发布了一半"。id 在前端生成，存储路径要用到。
      const rows = [];
      for (const [index, image] of images.entries()) {
        const wallpaperId = randomId();
        const uploaded = await uploadWallpaperImage(image.file!, wallpaperId, compressionSettings, {
          image: t("imageUploadFailedPrefix"),
          compressed: t("compressedUploadFailedPrefix"),
          preview: t("previewUploadFailedPrefix"),
        });
        rows.push({
          id: wallpaperId,
          date: draft.date,
          day_order: index + 1,
          theme: draft.theme,
          category_id: draft.category_id,
          title_cn: draft.title_cn,
          title_en: draft.title_en.trim() || null,
          story_cn: draft.story_cn,
          story_en: draft.story_en.trim() || null,
          tags: parseTags(draft.tags),
          ...uploaded,
          generation_method: "manual",
        });
      }

      const { error: insertError } = await supabase.from("wallpapers").insert(rows);
      if (insertError) throw new Error(`${t("contentSaveFailedPrefix")}${insertError.message}`);

      setStatus({ kind: "ok", message: tf("publishSuccess", draft.date) });
      setDraft(emptyDraft);
      setImages([]);
      setChecklist(emptyChecklist());
      clearDraft();
    } catch (err) {
      setStatus({ kind: "error", message: `${t("publishFailedPrefix")}${friendlyPublishError(extractErrorMessage(err))}` });
    } finally {
      setSubmitting(false);
    }
  }

  const sameDayCount = useSameDayCount(draft.date);

  return (
    <Layout subtitle={t("uploadSubtitle")} active="upload" navigate={navigate}>
      <form onSubmit={handleSubmit}>
        <label>
          {t("dateLabel")}
          <input type="date" required value={draft.date} onChange={(e) => update("date", e.target.value)} />
          {sameDayCount ? <span className="field-hint warn">{t("dateTakenError")}</span> : null}
        </label>
        <label>
          {t("themeLabel")}
          <input
            type="text"
            placeholder={t("themePlaceholder")}
            required
            value={draft.theme}
            onChange={(e) => update("theme", e.target.value)}
          />
        </label>
        <label>
          {t("categoryLabel")}
          <select required value={draft.category_id} onChange={(e) => update("category_id", e.target.value)}>
            <option value="">
              {categoriesError ? t("categoryErrorOption") : categories.length === 0 ? t("loadingText") : t("categoryPlaceholder")}
            </option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("uploadImageLabel")}
          <span className="field-hint">{t("uploadImagesHint")}</span>
          <input type="file" accept="image/*" multiple onChange={handleFileChange} />
        </label>
        <ImageSeriesEditor images={images} onChange={setImages} />
        <div className="row">
          <label>
            {t("titleCnLabel")}
            <input
              type="text"
              required
              value={draft.title_cn}
              onChange={(e) => update("title_cn", e.target.value)}
            />
          </label>
          <label className="optional">
            {t("titleEnLabel")}
            <input type="text" value={draft.title_en} onChange={(e) => update("title_en", e.target.value)} />
          </label>
        </div>
        <label>
          {t("storyCnLabel")}
          <textarea required value={draft.story_cn} onChange={(e) => update("story_cn", e.target.value)} />
        </label>
        <label className="optional">
          {t("storyEnLabel")}
          <textarea value={draft.story_en} onChange={(e) => update("story_en", e.target.value)} />
        </label>
        <label className="optional">
          {t("tagsLabel")}
          <input type="text" value={draft.tags} onChange={(e) => update("tags", e.target.value)} />
        </label>
        <PublishChecklist state={checklist} onChange={setChecklist} />
        {status && <div className={`status ${status.kind}`}>{status.message}</div>}
        <button type="submit" disabled={submitting || !!sameDayCount}>
          {images.length > 1 ? tf("publishSeriesButton", images.length) : t("publishButton")}
        </button>
      </form>
      {toast && <div className="toast">{toast}</div>}
    </Layout>
  );
}
