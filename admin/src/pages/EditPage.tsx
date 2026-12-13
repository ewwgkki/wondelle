import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { PublishChecklist } from "../components/PublishChecklist";
import { ImageSeriesEditor, imageFromFile, type SeriesImage } from "../components/ImageSeriesEditor";
import { fetchCategories } from "../lib/categories";
import type { Category } from "../supabase";
import { emptyChecklist, isChecklistComplete } from "../lib/checklist";
import { extractErrorMessage, friendlyPublishError } from "../lib/errors";
import { useSameDayCount } from "../lib/sameDay";
import { randomId } from "../lib/uuid";
import { removeWallpaperFiles, uploadWallpaperImage } from "../lib/wallpaperImage";
import {
  fetchCompressionSettings,
  DEFAULT_COMPRESSION_SETTINGS,
  type CompressionSettings,
} from "../lib/compressionSettings";
import { useLanguage } from "../lib/i18n";

type WallpaperRow = {
  id: string;
  date: string;
  day_order: number;
  theme: string;
  category_id: string | null;
  title_cn: string;
  title_en: string | null;
  story_cn: string;
  story_en: string | null;
  tags: string[] | null;
  image_url: string;
  compressed_url: string | null;
  preview_url: string | null;
};

type EditFields = {
  date: string;
  theme: string;
  category_id: string;
  title_cn: string;
  title_en: string;
  story_cn: string;
  story_en: string;
  tags: string;
};

const ROW_COLUMNS =
  "id, date, day_order, theme, category_id, title_cn, title_en, story_cn, story_en, tags, image_url, compressed_url, preview_url";

function parseTags(raw: string): string[] | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.split(",").map((t) => t.trim()).filter(Boolean);
}

function imageFromRow(row: WallpaperRow): SeriesImage {
  return {
    key: row.id,
    file: null,
    previewUrl: row.preview_url ?? row.compressed_url ?? row.image_url,
    existing: { id: row.id, image_url: row.image_url, compressed_url: row.compressed_url, preview_url: row.preview_url },
  };
}

// 编辑的是"一天的一整组"：同一天的所有行共用标题/故事/分类/标签（保存时
// 整组一起写），图片可以单独换顺序、替换、删除，也可以往组里追加。从
// 图库点进来时带的是这组里某一行的 id，这里据此找到它那一天的全部行。
export function EditPage({ id, navigate }: { id: string; navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  // 保存前数据库里这一组的样子（顺序 = day_order）。
  const [originalRows, setOriginalRows] = useState<WallpaperRow[] | null>(null);
  const [fields, setFields] = useState<EditFields | null>(null);
  const [images, setImages] = useState<SeriesImage[]>([]);
  const [checklist, setChecklist] = useState(emptyChecklist());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  // 压缩质量是后台可调的（压缩设置页），读不到就退回代码里的默认值。
  const [compressionSettings, setCompressionSettings] = useState<CompressionSettings>(DEFAULT_COMPRESSION_SETTINGS);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    fetchCompressionSettings().then(setCompressionSettings);
    fetchCategories()
      .then(setCategories)
      .catch((err) => setCategoriesError(extractErrorMessage(err)));
  }, []);

  const loadDay = useCallback(
    async (date: string) => {
      const { data, error } = await supabase
        .from("wallpapers")
        .select(ROW_COLUMNS)
        .eq("date", date)
        .order("day_order", { ascending: true });
      if (error || !data || data.length === 0) {
        setLoadError(error?.message ?? t("notFound"));
        return;
      }
      const rows = data as WallpaperRow[];
      const first = rows[0];
      setOriginalRows(rows);
      setImages(rows.map(imageFromRow));
      setChecklist(emptyChecklist());
      setFields({
        date: first.date,
        theme: first.theme,
        category_id: first.category_id ?? "",
        title_cn: first.title_cn,
        title_en: first.title_en ?? "",
        story_cn: first.story_cn,
        story_en: first.story_en ?? "",
        tags: (first.tags ?? []).join(", "),
      });
    },
    [t],
  );

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from("wallpapers").select("date").eq("id", id).maybeSingle();
      if (error || !data) {
        setLoadError(error?.message ?? t("notFound"));
        return;
      }
      await loadDay(data.date as string);
    })();
  }, [id, loadDay, t]);

  function update<K extends keyof EditFields>(key: K, value: EditFields[K]) {
    setFields((f) => (f ? { ...f, [key]: value } : f));
  }

  function handleAddFiles(e: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (selected.length === 0) return;
    setImages((prev) => [...prev, ...selected.map(imageFromFile)]);
    setChecklist(emptyChecklist());
    setToast(tf("imagesImportedToast", selected.length));
  }

  // 有新文件（新加的或替换的）就要重新过一遍发布检查清单；只改文字/顺序
  // 不需要。
  const hasNewFiles = images.some((img) => img.file);
  // 一天只能有一组，所以只有把日期改到另一个已经有内容的日子时才拦下来；
  // 日期没动时那一天的内容就是这组自己。
  const originalDate = originalRows?.[0]?.date ?? "";
  const targetDayCount = useSameDayCount(fields && fields.date !== originalDate ? fields.date : "");
  const movingToTakenDay = !!targetDayCount;

  useEffect(() => {
    if (hasNewFiles) setChecklist(emptyChecklist());
  }, [hasNewFiles]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!fields || !originalRows) return;
    setStatus(null);
    setSubmitting(true);
    try {
      if (!fields.date) throw new Error(t("pickDateError"));
      if (movingToTakenDay) throw new Error(t("dateTakenError"));
      if (!fields.category_id) throw new Error(t("pickCategoryError"));
      if (images.length === 0) throw new Error(t("seriesEmptyError"));
      if (hasNewFiles && !isChecklistComplete(checklist)) {
        document.querySelector(".checklist")?.scrollIntoView({ behavior: "smooth", block: "center" });
        throw new Error(t("checklistRequiredError"));
      }

      const shared = {
        date: fields.date,
        theme: fields.theme,
        category_id: fields.category_id,
        title_cn: fields.title_cn,
        title_en: fields.title_en.trim() || null,
        story_cn: fields.story_cn,
        story_en: fields.story_en.trim() || null,
        tags: parseTags(fields.tags),
      };
      const errorPrefixes = {
        image: t("imageUploadFailedPrefix"),
        compressed: t("compressedUploadFailedPrefix"),
        preview: t("previewUploadFailedPrefix"),
      };
      const staleFiles: (string | null)[] = [];

      // 1. 去掉的那几张：删行，最后再清理它们的文件。
      const keptIds = new Set(images.filter((img) => img.existing).map((img) => img.existing!.id));
      const removedRows = originalRows.filter((row) => !keptIds.has(row.id));
      if (removedRows.length > 0) {
        const { error } = await supabase
          .from("wallpapers")
          .delete()
          .in("id", removedRows.map((row) => row.id));
        if (error) throw new Error(error.message);
        for (const row of removedRows) staleFiles.push(row.image_url, row.compressed_url, row.preview_url);
      }

      // 2. 共用的文字/日期写进这组所有保留下来的行。
      if (keptIds.size > 0) {
        const { error } = await supabase.from("wallpapers").update(shared).in("id", [...keptIds]);
        if (error) throw new Error(error.message);
      }

      // 3. 替换图片 / 4. 新加图片。新行先插在一个不会撞车的临时序号上，
      // 第 5 步再统一排好。
      const finalIds: string[] = [];
      let tempOrder = 1000;
      for (const img of images) {
        if (img.existing && !img.file) {
          finalIds.push(img.existing.id);
        } else if (img.existing && img.file) {
          const uploaded = await uploadWallpaperImage(img.file, img.existing.id, compressionSettings, errorPrefixes);
          const { error } = await supabase.from("wallpapers").update(uploaded).eq("id", img.existing.id);
          if (error) throw new Error(error.message);
          staleFiles.push(img.existing.image_url, img.existing.compressed_url, img.existing.preview_url);
          finalIds.push(img.existing.id);
        } else if (img.file) {
          const newId = randomId();
          const uploaded = await uploadWallpaperImage(img.file, newId, compressionSettings, errorPrefixes);
          const { error } = await supabase.from("wallpapers").insert({
            id: newId,
            ...shared,
            day_order: tempOrder++,
            ...uploaded,
            generation_method: "manual",
          });
          if (error) throw new Error(`${t("contentSaveFailedPrefix")}${error.message}`);
          finalIds.push(newId);
        }
      }

      // 5. 组内顺序 = 缩略图排的顺序，第一张 day_order = 1。
      const { error: orderError } = await supabase.rpc("reorder_day", { p_ids: finalIds });
      if (orderError) throw new Error(orderError.message);

      await removeWallpaperFiles(staleFiles);

      setStatus({ kind: "ok", message: t("saveSuccess") });
      await loadDay(fields.date);
    } catch (err) {
      setStatus({ kind: "error", message: `${t("saveFailedPrefix")}${friendlyPublishError(extractErrorMessage(err))}` });
    } finally {
      setSubmitting(false);
    }
  }

  if (loadError) {
    return (
      <Layout subtitle={t("editSubtitle")} active="gallery" navigate={navigate}>
        <div className="status error">
          {t("loadFailedPrefix")}
          {loadError}
        </div>
      </Layout>
    );
  }

  if (!fields || !originalRows) {
    return (
      <Layout subtitle={t("editSubtitle")} active="gallery" navigate={navigate}>
        <div>{t("loadingText")}</div>
      </Layout>
    );
  }

  return (
    <Layout subtitle={t("editSubtitle")} active="gallery" navigate={navigate}>
      <button className="secondary" onClick={() => navigate({ name: "gallery" })}>
        {t("backToList")}
      </button>
      <form onSubmit={handleSubmit}>
        <label>
          {t("dateLabel")}
          <input type="date" required value={fields.date} onChange={(e) => update("date", e.target.value)} />
          {movingToTakenDay ? <span className="field-hint warn">{t("dateTakenError")}</span> : null}
        </label>
        <label>
          {t("themeLabel")}
          <input type="text" required value={fields.theme} onChange={(e) => update("theme", e.target.value)} />
        </label>
        <label>
          {t("categoryLabel")}
          <select required value={fields.category_id} onChange={(e) => update("category_id", e.target.value)}>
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
          {t("seriesImagesLabel")}
          <span className="field-hint">{t("seriesEditHint")}</span>
        </label>
        <ImageSeriesEditor images={images} onChange={setImages} allowReplace />
        <label className="optional">
          {t("seriesAddImagesLabel")}
          <input type="file" accept="image/*" multiple onChange={handleAddFiles} />
        </label>
        {hasNewFiles && <PublishChecklist state={checklist} onChange={setChecklist} />}
        <div className="row">
          <label>
            {t("titleCnLabel")}
            <input
              type="text"
              required
              value={fields.title_cn}
              onChange={(e) => update("title_cn", e.target.value)}
            />
          </label>
          <label className="optional">
            {t("titleEnLabel")}
            <input type="text" value={fields.title_en} onChange={(e) => update("title_en", e.target.value)} />
          </label>
        </div>
        <label>
          {t("storyCnLabel")}
          <textarea required value={fields.story_cn} onChange={(e) => update("story_cn", e.target.value)} />
        </label>
        <label className="optional">
          {t("storyEnLabel")}
          <textarea value={fields.story_en} onChange={(e) => update("story_en", e.target.value)} />
        </label>
        <label className="optional">
          {t("tagsLabel")}
          <input type="text" value={fields.tags} onChange={(e) => update("tags", e.target.value)} />
        </label>
        {status && <div className={`status ${status.kind}`}>{status.message}</div>}
        <button
          type="submit"
          disabled={submitting || movingToTakenDay}
        >
          {t("saveButton")}
        </button>
      </form>
      {toast && <div className="toast">{toast}</div>}
    </Layout>
  );
}
