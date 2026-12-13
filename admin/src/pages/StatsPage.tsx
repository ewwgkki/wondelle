import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import type { Page } from "../App";
import { Layout } from "../components/Layout";
import { useLanguage } from "../lib/i18n";

type StatsRow = {
  id: string;
  date: string;
  title_cn: string;
  views: number;
  downloads: number;
  favorites: number;
  likes: number;
  shares: number;
  // Position within its day's set, only when that day has more than one
  // image — shown after the title so a set's images can be told apart.
  dayIndex: number | null;
};

type RetentionStats = {
  active_users: number;
  retained_7d: number;
  retained_30d: number;
};

type SortKey = "date" | "views" | "downloads" | "favorites" | "likes" | "shares";

export function StatsPage({ navigate }: { navigate: (page: Page) => void }) {
  const { t, tf } = useLanguage();
  const [rows, setRows] = useState<StatsRow[] | null>(null);
  const [registeredUsers, setRegisteredUsers] = useState<number | null>(null);
  const [retention, setRetention] = useState<RetentionStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 之前固定按"保存次数"排序、同分再按日期倒序，结果大部分壁纸保存次数都是
  // 0，实际上等于"按日期排"，但只要有一个 0 次以外的分数插进来就会打断日期
  // 顺序，看着很乱。改成点表头自己选排序字段，默认还是按保存次数（这个页面
  // 叫"下载排行榜"），想按日期或者浏览量看，点一下表头就行。
  const [sortKey, setSortKey] = useState<SortKey>("downloads");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  useEffect(() => {
    (async () => {
      const [
        { data: wallpapers, error: wpError },
        { data: downloadCounts, error: countError },
        { data: favoriteCounts, error: favoriteError },
        { data: userCount },
        { data: retentionRows },
      ] = await Promise.all([
        supabase.from("wallpapers").select("id, date, day_order, title_cn, view_count, like_count, share_count"),
        supabase.rpc("wallpaper_download_counts"),
        supabase.rpc("wallpaper_favorite_counts"),
        supabase.rpc("registered_user_count"),
        supabase.rpc("user_retention_stats"),
      ]);

      if (wpError || countError || favoriteError) {
        setError((wpError ?? countError ?? favoriteError)!.message);
        return;
      }
      if (typeof userCount === "number") setRegisteredUsers(userCount);
      if (retentionRows && retentionRows.length > 0) setRetention(retentionRows[0]);

      const downloadsByWallpaper = new Map<string, number>();
      for (const row of (downloadCounts ?? []) as { wallpaper_id: string; downloads: number }[]) {
        downloadsByWallpaper.set(row.wallpaper_id, Number(row.downloads));
      }
      const favoritesByWallpaper = new Map<string, number>();
      for (const row of (favoriteCounts ?? []) as { wallpaper_id: string; favorites: number }[]) {
        favoritesByWallpaper.set(row.wallpaper_id, Number(row.favorites));
      }

      type Row = {
        id: string;
        date: string;
        day_order: number;
        title_cn: string;
        view_count: number | null;
        like_count: number | null;
        share_count: number | null;
      };
      const list = (wallpapers ?? []) as Row[];
      const perDay = new Map<string, number>();
      for (const w of list) perDay.set(w.date, (perDay.get(w.date) ?? 0) + 1);
      const computed = list.map((w) => ({
        id: w.id,
        date: w.date,
        title_cn: w.title_cn,
        views: w.view_count ?? 0,
        downloads: downloadsByWallpaper.get(w.id) ?? 0,
        favorites: favoritesByWallpaper.get(w.id) ?? 0,
        likes: w.like_count ?? 0,
        shares: w.share_count ?? 0,
        dayIndex: (perDay.get(w.date) ?? 0) > 1 ? w.day_order : null,
      }));

      setRows(computed);
    })();
  }, []);

  if (error) {
    return (
      <Layout subtitle={t("statsSubtitle")} active="stats" navigate={navigate}>
        <div className="status error">
          {t("loadFailedPrefix")}
          {error}
        </div>
      </Layout>
    );
  }

  if (!rows) {
    return (
      <Layout subtitle={t("statsSubtitle")} active="stats" navigate={navigate}>
        <div>{t("loadingText")}</div>
      </Layout>
    );
  }

  if (rows.length === 0) {
    return (
      <Layout subtitle={t("statsSubtitle")} active="stats" navigate={navigate}>
        <div>{t("statsNone")}</div>
      </Layout>
    );
  }

  const totalViews = rows.reduce((sum, r) => sum + r.views, 0);
  const totalDownloads = rows.reduce((sum, r) => sum + r.downloads, 0);
  const totalFavorites = rows.reduce((sum, r) => sum + r.favorites, 0);
  const totalLikes = rows.reduce((sum, r) => sum + r.likes, 0);
  const totalShares = rows.reduce((sum, r) => sum + r.shares, 0);

  const dir = sortDir === "desc" ? -1 : 1;
  const sortedRows = [...rows].sort((a, b) => {
    if (sortKey === "date") {
      if (a.date !== b.date) return a.date < b.date ? -dir : dir;
      return (a.dayIndex ?? 0) - (b.dayIndex ?? 0);
    }
    return (a[sortKey] - b[sortKey]) * dir;
  });

  function sortIndicator(key: SortKey) {
    if (key !== sortKey) return "";
    return sortDir === "desc" ? " ▼" : " ▲";
  }

  return (
    <Layout subtitle={t("statsSubtitle")} active="stats" navigate={navigate}>
      <div>
        {tf("statsSummary", totalViews, totalDownloads, totalFavorites, rows.length)}
        {registeredUsers !== null && <>{tf("statsRegisteredUsers", registeredUsers)}</>}
      </div>
      <div>{tf("statsEngagement", totalLikes, totalShares)}</div>
      {retention && <div>{tf("statsRetention", retention.active_users, retention.retained_7d, retention.retained_30d)}</div>}
      <table className="stats-table">
        <thead>
          <tr>
            <th>{t("statsColRank")}</th>
            <th className="sortable" onClick={() => handleSort("date")}>
              {t("statsColDate")}
              {sortIndicator("date")}
            </th>
            <th>{t("statsColTitle")}</th>
            <th className="sortable" onClick={() => handleSort("views")}>
              {t("statsColViews")}
              {sortIndicator("views")}
            </th>
            <th className="sortable" onClick={() => handleSort("downloads")}>
              {t("statsColDownloads")}
              {sortIndicator("downloads")}
            </th>
            <th className="sortable" onClick={() => handleSort("favorites")}>
              {t("statsColFavorites")}
              {sortIndicator("favorites")}
            </th>
            <th className="sortable" onClick={() => handleSort("likes")}>
              {t("statsColLikes")}
              {sortIndicator("likes")}
            </th>
            <th className="sortable" onClick={() => handleSort("shares")}>
              {t("statsColShares")}
              {sortIndicator("shares")}
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r, i) => (
            <tr key={r.id}>
              <td>{i + 1}</td>
              <td>{r.date}</td>
              <td>
                {r.title_cn}
                {r.dayIndex !== null && <span className="field-hint"> · {tf("seriesNthLabel", r.dayIndex)}</span>}
              </td>
              <td>{r.views}</td>
              <td>{r.downloads}</td>
              <td>{r.favorites}</td>
              <td>{r.likes}</td>
              <td>{r.shares}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Layout>
  );
}
