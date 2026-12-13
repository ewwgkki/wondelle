import { useEffect, useState } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { fetchCategories } from "../lib/categories";
import type { Category } from "../supabase";
import { removeWallpaperFiles } from "../lib/wallpaperImage";
import { getTodayLocalDate } from "../lib/date";
import { downloadWallpapersBackup } from "../lib/exportBackup";
import { extractErrorMessage } from "../lib/errors";
import { useLanguage } from "../lib/i18n";

export type GalleryItem = {
  id: string;
  date: string;
  day_order: number;
  theme: string;
  category_id: string | null;
  title_cn: string;
  image_url: string;
  compressed_url: string | null;
  preview_url: string | null;
};

// 一天一行：同一天的几张是一组（共用标题/故事），这里显示第一张，标出
// 一共几张。拖动、编辑、删除都是对整组。
type GalleryGroup = { date: string; items: GalleryItem[] };

function groupByDay(items: GalleryItem[]): GalleryGroup[] {
  const groups: GalleryGroup[] = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }
  return groups;
}

function GalleryRow({
  group,
  categoryName,
  draggable,
  locked,
  onEdit,
  onDelete,
  onZoom,
}: {
  group: GalleryGroup;
  categoryName: string;
  draggable: boolean;
  locked: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onZoom: (imageUrl: string) => void;
}) {
  const { t, tf } = useLanguage();
  const first = group.items[0];
  // disabled 不只是不渲染把手——dnd-kit 自己也会拒绝把这一行当拖动起点或
  // 放置目标，所以"已发布的日期不会被排序挤动"这件事从根上就成立，不是
  // 只靠隐藏按钮做视觉上的假象。
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({
    id: first.id,
    disabled: locked,
  });
  const style = draggable
    ? { transform: CSS.Transform.toString(transform), transition }
    : undefined;

  return (
    <div className={`gallery-row${locked ? " locked" : ""}`} ref={draggable ? setNodeRef : undefined} style={style}>
      {draggable && !locked && (
        <button className="drag-handle" aria-label="拖动排序" {...attributes} {...listeners}>
          ⠿
        </button>
      )}
      {/* 列表缩略图故意不用 image_url（原图常常好几 MB）——跟 mobile 的
          displayImageUrl() 用同一个优先级，上百张缩略图一起渲染时差距很大。
          放大看细节才用原图，见下面 lightbox 那里。 */}
      {/* 一组几张就并排显示几张（顺序 = day_order，第一张是今日页默认那张），
          点哪张放大哪张。 */}
      <div className={`gallery-thumbs${group.items.length > 1 ? " series" : ""}`}>
        {group.items.map((w) => (
          <img
            key={w.id}
            src={w.preview_url ?? w.compressed_url ?? w.image_url}
            alt=""
            loading="lazy"
            className="gallery-thumb"
            onClick={() => onZoom(w.image_url)}
          />
        ))}
      </div>
      <div className="gallery-info">
        <div className="manage-date">
          {group.date}
          {group.items.length > 1 && <span className="gallery-count">{tf("seriesCountBadge", group.items.length)}</span>}
        </div>
        <div className="manage-title">{first.title_cn}</div>
        <div className="manage-meta">{categoryName}</div>
        {locked && <div className="locked-badge">{t("lockedBadge")}</div>}
      </div>
      <div className="gallery-actions">
        <button className="secondary" onClick={onEdit}>
          {t("editButton")}
        </button>
        <button className="secondary danger" onClick={onDelete}>
          {t("deleteButton")}
        </button>
      </div>
    </div>
  );
}

export function GalleryPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [items, setItems] = useState<GalleryItem[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{ kind: "ok" | "error"; message: string } | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  useEffect(() => {
    if (!zoomUrl) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setZoomUrl(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [zoomUrl]);

  async function handleExport() {
    setExporting(true);
    setExportStatus(null);
    try {
      const count = await downloadWallpapersBackup();
      if (count === null) return; // 用户在保存对话框里点了取消，不算失败，不用提示
      setExportStatus({ kind: "ok", message: tf("exportSuccess", count) });
    } catch (err) {
      setExportStatus({ kind: "error", message: `${t("exportFailedPrefix")}${extractErrorMessage(err)}` });
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function load() {
    const [{ data, error }, cats] = await Promise.all([
      supabase
        .from("wallpapers")
        .select("id, date, day_order, theme, category_id, title_cn, image_url, compressed_url, preview_url")
        .order("date", { ascending: false })
        .order("day_order", { ascending: true }),
      fetchCategories()
        .then((cats) => {
          setCategoriesError(null);
          return cats;
        })
        .catch((err) => {
          setCategoriesError(err instanceof Error ? err.message : String(err));
          return [] as Category[];
        }),
    ]);
    // 每次成功 load 都要显式清掉上一次的 error——不然一次失败（比如拖拽排序时
    // RPC 报错）会让错误提示永远挂在页面上，即使紧接着的重新加载已经成功。
    setError(error ? error.message : null);
    if (!error) setItems(data as GalleryItem[]);
    setCategories(cats);
  }

  async function handleDelete(group: GalleryGroup) {
    const first = group.items[0];
    const message =
      group.items.length > 1
        ? tf("deleteSeriesConfirm", first.title_cn, group.date, group.items.length)
        : tf("deleteConfirm", first.title_cn, group.date);
    if (!window.confirm(message)) return;
    const { error } = await supabase
      .from("wallpapers")
      .delete()
      .in("id", group.items.map((w) => w.id));
    if (error) {
      setError(error.message);
      return;
    }
    await removeWallpaperFiles(group.items.flatMap((w) => [w.image_url, w.compressed_url, w.preview_url]));
    load();
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!items || !over || active.id === over.id) return;
    const groups = groupByDay(items);
    const oldIndex = groups.findIndex((g) => g.items[0].id === active.id);
    const newIndex = groups.findIndex((g) => g.items[0].id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    // dnd-kit's per-row `disabled` already refuses to start/drop a drag on a
    // locked (already-published) row, so this never fires in practice —
    // kept as a cheap second check rather than trusting a third-party
    // library alone to enforce "published dates never move."
    const today = getTodayLocalDate();
    if (groups[oldIndex].date <= today || groups[newIndex].date <= today) return;

    // Optimistic, for instant feedback: the groups swap positions; the
    // dates shown are corrected by the reload below.
    setItems(arrayMove(groups, oldIndex, newIndex).flatMap((g) => g.items));

    // 整组换日期，组内顺序不变，见 supabase/wallpaper_series.sql。
    const { error } = await supabase.rpc("reorder_wallpaper", {
      dragged_id: active.id as string,
      target_id: over.id as string,
    });
    // Refetch first (either way, so the optimistic reorder above gets
    // corrected back to the server's real order if the RPC failed), THEN
    // apply the RPC error — load() unconditionally clears `error` based on
    // the wallpapers query result, which normally succeeds even when this
    // RPC didn't, so setting the error before load() let it erase its own
    // error within the same drag before Kai ever saw it.
    await load();
    if (error) setError(error.message);
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  if (!items) {
    // 还没拿到过任何数据：如果这唯一一次加载就失败了，没有旧数据可以垫底，
    // 只能整页显示错误；否则显示加载中。
    return (
      <Layout subtitle={t("gallerySubtitle")} active="gallery" navigate={navigate}>
        {error ? (
          <div className="status error">
            {t("loadFailedPrefix")}
            {error}
          </div>
        ) : (
          <div>{t("loadingText")}</div>
        )}
      </Layout>
    );
  }

  const needle = search.trim().toLowerCase();
  const groups = groupByDay(items);
  const filtered = groups.filter(
    (g) =>
      !needle ||
      [g.date, g.items[0].title_cn, g.items[0].theme].some((v) => v.toLowerCase().includes(needle)),
  );
  const dragEnabled = needle === "";
  const categoriesNote = categoriesError ? t("categoriesErrorNote") : "";
  const today = getTodayLocalDate();
  // items 本来就按 date 降序取的（见 load()），第一条就是排期最后一天。
  const lastDate = items[0]?.date ?? null;
  const daysLeft = lastDate
    ? Math.round((new Date(lastDate).getTime() - new Date(today).getTime()) / 86400000)
    : null;

  return (
    <Layout subtitle={t("gallerySubtitle")} active="gallery" navigate={navigate}>
      {/* 已经有数据可以显示时，一次刷新失败只显示成小提示条，不整页替换掉
          已经加载好的 52 条内容——之前的写法会因为一次拖拽排序的瞬时报错
          把整个列表都藏起来。 */}
      {error && (
        <div className="status error">
          {t("loadFailedPrefix")}
          {error}
        </div>
      )}
      {lastDate && daysLeft !== null && (
        <div className={`content-runway${daysLeft < 14 ? " warning" : ""}`}>{tf("contentRunway", lastDate, daysLeft)}</div>
      )}
      <div className="topbar-actions" style={{ marginBottom: 12 }}>
        <input
          type="search"
          className="search-input"
          style={{ marginBottom: 0, flex: 1 }}
          placeholder={t("searchPlaceholder")}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button className="secondary" onClick={handleExport} disabled={exporting}>
          {exporting ? t("exportingButton") : t("exportButton")}
        </button>
      </div>
      {exportStatus && <div className={`status ${exportStatus.kind}`}>{exportStatus.message}</div>}
      <div>
        {needle
          ? tf("searchResultCount", filtered.length, groups.length, categoriesNote)
          : tf("totalCount", groups.length, categoriesNote)}
      </div>
      {filtered.length === 0 ? (
        <p className="subtitle">{t("noResults")}</p>
      ) : dragEnabled ? (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <SortableContext items={filtered.map((g) => g.items[0].id)} strategy={verticalListSortingStrategy}>
            <div className="gallery-list">
              {filtered.map((g) => (
                <GalleryRow
                  key={g.items[0].id}
                  group={g}
                  categoryName={categoryNameById.get(g.items[0].category_id ?? "") ?? t("uncategorized")}
                  draggable
                  locked={g.date <= today}
                  onEdit={() => navigate({ name: "edit", id: g.items[0].id })}
                  onDelete={() => handleDelete(g)}
                  onZoom={setZoomUrl}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="gallery-list">
          {filtered.map((g) => (
            <GalleryRow
              key={g.items[0].id}
              group={g}
              categoryName={categoryNameById.get(g.items[0].category_id ?? "") ?? t("uncategorized")}
              draggable={false}
              locked={g.date <= today}
              onEdit={() => navigate({ name: "edit", id: g.items[0].id })}
              onDelete={() => handleDelete(g)}
              onZoom={setZoomUrl}
            />
          ))}
        </div>
      )}
      {zoomUrl && (
        <div className="lightbox-overlay" onClick={() => setZoomUrl(null)}>
          <img src={zoomUrl} alt="" className="lightbox-image" />
        </div>
      )}
    </Layout>
  );
}
