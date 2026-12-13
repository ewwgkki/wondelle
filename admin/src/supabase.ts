import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — copy .env.example to .env and fill them in.",
  );
}

export const supabase = createClient(url, anonKey);

export type Category = { id: string; name: string };

export type WallpaperDownloadCount = { wallpaper_id: string; downloads: number };

export type WallpaperListItem = {
  id: string;
  date: string;
  theme: string;
  category_id: string | null;
  title_cn: string;
  image_url: string;
};

export type WallpaperDetail = {
  id: string;
  date: string;
  theme: string;
  category_id: string | null;
  title_cn: string;
  title_en: string | null;
  story_cn: string;
  story_en: string | null;
  tags: string[] | null;
  image_url: string;
};
