-- app_releases.sql 里的写权限犯了跟 wallpapers 表一样的错：对 to authenticated
-- 开放，注释假设"只有 Kai 能登录"——账号系统上线后这个假设不成立，任何
-- App 用户（哪怕只是打开 App 的匿名会话）都拿着 authenticated 这个角色。
-- 危害比 wallpapers 那次还大：mobile 端会把这张表最新一行的 apk_url 当"新
-- 版本下载地址"直接展示给用户，被恶意写入的话就是给用户推荐任意文件下载。
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run（依赖 admin_users.sql
-- 已经跑过）

-- Dropped by both names (old and new) so this file can be re-run safely —
-- `create policy` errors on a name that already exists, and the first run
-- leaves "admin can write app_releases" in place for a second run to hit.
drop policy if exists "authenticated can write app_releases" on app_releases;
drop policy if exists "admin can write app_releases" on app_releases;
create policy "admin can write app_releases"
  on app_releases for all
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()))
  with check (exists (select 1 from admin_users where user_id = auth.uid()));

-- 同一轮 review 里发现的另一个遗留问题：account_system.sql 里的
-- registered_user_stats() 从来没被任何代码调用过，而且没有 admin_users
-- 检查——Task 9 加的 registered_user_count() 已经是这个数字的正确、加了
-- 权限检查的版本，这个没用到的旧函数直接删掉。
drop function if exists public.registered_user_stats();
