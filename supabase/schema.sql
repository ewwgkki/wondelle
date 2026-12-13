-- Little Wonder — 初始数据库表结构
-- 对照 Little_Wonder_技术方案.md 第三节
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

-- 分类表：先建这张，因为 wallpapers 表要引用它
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

-- 核心表：每天一条内容
create table wallpapers (
  id uuid primary key default gen_random_uuid(),
  date date not null unique,
  theme text not null,
  category_id uuid references categories(id),
  title_cn text not null,
  title_en text,
  story_cn text not null,
  story_en text,
  tags text[],
  image_url text not null,
  thumbnail_url text,
  width int,
  height int,
  generation_method text not null default 'manual',
  created_at timestamptz not null default now()
);

-- 收藏：用户 + 壁纸 的多对多关系
create table favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallpaper_id uuid not null references wallpapers(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, wallpaper_id)
);

-- 下载记录：用于后面复盘留存/下载等指标
create table downloads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallpaper_id uuid not null references wallpapers(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- 权限设置：内容对所有人（包括未登录用户）可读，
-- 但只有后台（service role，不是普通用户）能写入/修改，
-- 避免任何人绕过密码保护的上传表单直接改数据库。
alter table categories enable row level security;
alter table wallpapers enable row level security;
alter table favorites enable row level security;
alter table downloads enable row level security;

create policy "categories are publicly readable"
  on categories for select
  using (true);

create policy "wallpapers are publicly readable"
  on wallpapers for select
  using (true);

-- 收藏/下载：登录用户只能看到、增删自己的记录
create policy "users manage their own favorites"
  on favorites for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "users manage their own downloads"
  on downloads for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 预置九个分类（对照 CLAUDE.md 的分类占比目标）
insert into categories (name) values
  ('Nature'), ('Nostalgia'), ('Fantasy'), ('Inspirational'),
  ('Adventure'), ('Peace/Relaxation'), ('Sci-Fi/Future'),
  ('Animals'), ('Architecture');
