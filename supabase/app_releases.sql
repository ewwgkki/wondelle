-- 版本更新检查：给"关于"页面的"检查更新"按钮提供数据源。
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

create table app_releases (
  id uuid primary key default gen_random_uuid(),
  platform text not null check (platform in ('android', 'ios')),
  version text not null,
  apk_url text,
  release_notes text,
  created_at timestamptz not null default now()
);

alter table app_releases enable row level security;

create policy "app_releases are publicly readable"
  on app_releases for select
  using (true);

-- 跟 wallpapers 表一样，只有登录过的账号（Kai 自己）能发布新版本记录。
create policy "authenticated can write app_releases"
  on app_releases for all
  to authenticated
  using (true)
  with check (true);

-- 每次出新安卓包，跑一条类似这样的插入（把 apk_url 换成真实下载地址）：
-- insert into app_releases (platform, version, apk_url, release_notes)
-- values ('android', '1.1.0', 'https://.../wondelle-1.1.0.apk', '修复了滑动手感问题');
