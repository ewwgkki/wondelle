-- 收紧 wallpapers 表的写权限和统计函数，从"任何登录账号"改成"只有
-- admin_users 白名单里的账号"——见 admin_users.sql 的说明。这个文件必须
-- 在 admin_users.sql 之后跑（依赖那张表已经存在）。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

-- Each new policy is dropped-then-created (not just the old name it
-- replaces) so this file can be re-run safely — Postgres errors on
-- `create policy` for a name that already exists, and the first run
-- leaves these names in place for any second run to collide with.
drop policy if exists "authenticated can insert wallpapers" on wallpapers;
drop policy if exists "admin can insert wallpapers" on wallpapers;
create policy "admin can insert wallpapers"
  on wallpapers for insert
  to authenticated
  with check (exists (select 1 from admin_users where user_id = auth.uid()));

drop policy if exists "authenticated can update wallpapers" on wallpapers;
drop policy if exists "admin can update wallpapers" on wallpapers;
create policy "admin can update wallpapers"
  on wallpapers for update
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()))
  with check (exists (select 1 from admin_users where user_id = auth.uid()));

drop policy if exists "authenticated can delete wallpapers" on wallpapers;
drop policy if exists "admin can delete wallpapers" on wallpapers;
create policy "admin can delete wallpapers"
  on wallpapers for delete
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()));

drop policy if exists "authenticated full access to wallpapers bucket" on storage.objects;
drop policy if exists "admin full access to wallpapers bucket" on storage.objects;
create policy "admin full access to wallpapers bucket"
  on storage.objects for all
  to authenticated
  using (
    bucket_id = 'wallpapers'
    and exists (select 1 from admin_users where user_id = auth.uid())
  )
  with check (
    bucket_id = 'wallpapers'
    and exists (select 1 from admin_users where user_id = auth.uid())
  );

-- wallpaper_download_counts() returns aggregate business metrics (not
-- personal data), but regular app users shouldn't be able to query it
-- either — self-checks admin_users inside the function body rather than
-- relying on the grant alone, so it stays safe even if the grant is ever
-- widened by accident later.
create or replace function public.wallpaper_download_counts()
returns table (wallpaper_id uuid, downloads bigint)
language sql
security definer
set search_path = public
as $$
  select wallpaper_id, count(*) as downloads
  from downloads
  where exists (select 1 from admin_users where user_id = auth.uid())
  group by wallpaper_id;
$$;

-- increment_wallpaper_view is intentionally left as-is: every regular app
-- user triggers it just by viewing a wallpaper, so it must stay callable
-- by any authenticated (including anonymous-session) user.
