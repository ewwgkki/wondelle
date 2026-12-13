-- 两个新的 Stats 页面指标，跟 wallpaper_download_counts / registered_user_count
-- 走的是同一套模式：数据库函数里自己检查 admin_users 白名单，不是只靠
-- grant 挡人，哪怕以后不小心把 grant 开给了所有 authenticated 用户，
-- 非管理员调用也只会拿到空结果，不会暴露别人的收藏/使用数据。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run（依赖 admin_users.sql
-- 已经跑过）

-- 每张壁纸的收藏次数，跟 wallpaper_download_counts 是一对，Stats 页面用来
-- 加一列"收藏次数"。
create or replace function public.wallpaper_favorite_counts()
returns table (wallpaper_id uuid, favorites bigint)
language sql
security definer
set search_path = public
as $$
  select wallpaper_id, count(*) as favorites
  from favorites
  where exists (select 1 from admin_users where user_id = auth.uid())
  group by wallpaper_id;
$$;

grant execute on function public.wallpaper_favorite_counts() to authenticated;

-- 留存指标：把"留存"定义成"这个用户第一次和最近一次收藏/下载动作之间隔了
-- 多久"——只看真正有过互动的用户（不是单纯打开过 App），用已经在收集的
-- favorites/downloads 数据算，不需要另外加埋点。数字小的时候（Beta 阶段）
-- 这个定义比精确的"次日留存/周留存"更有意义：告诉你的是"有多少人不是收藏
-- /下载一次就不再回来了"，不是要做严格的同期群分析。
create or replace function public.user_retention_stats()
returns table (active_users bigint, retained_7d bigint, retained_30d bigint)
language sql
security definer
set search_path = public
as $$
  with activity as (
    select user_id, created_at from favorites
    union all
    select user_id, created_at from downloads
  ),
  spans as (
    select user_id, min(created_at) as first_seen, max(created_at) as last_seen
    from activity
    where exists (select 1 from admin_users where user_id = auth.uid())
    group by user_id
  )
  select
    count(*)::bigint as active_users,
    count(*) filter (where last_seen - first_seen >= interval '7 days')::bigint as retained_7d,
    count(*) filter (where last_seen - first_seen >= interval '30 days')::bigint as retained_30d
  from spans;
$$;

grant execute on function public.user_retention_stats() to authenticated;
