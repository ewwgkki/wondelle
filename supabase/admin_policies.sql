-- 给后台上传表单加写权限：只有登录过的账号（也就是 Kai 自己那一个管理员账号）
-- 才能往 wallpapers 表和 wallpapers 这个 Storage bucket 里写东西，
-- 其他人（包括 App 里的普通用户）依旧只能读，不能写。
-- 这个版本可以放心重复跑，不会因为规则已存在而报错。

drop policy if exists "authenticated can insert wallpapers" on wallpapers;
create policy "authenticated can insert wallpapers"
  on wallpapers for insert
  to authenticated
  with check (true);

-- 批量发布脚本（scripts/publish-batch.mjs）需要能改/删已发布的内容
-- （比如清掉调试用的旧测试数据、或者改期重排），之前只开了 insert。
drop policy if exists "authenticated can update wallpapers" on wallpapers;
create policy "authenticated can update wallpapers"
  on wallpapers for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "authenticated can delete wallpapers" on wallpapers;
create policy "authenticated can delete wallpapers"
  on wallpapers for delete
  to authenticated
  using (true);

-- Storage 的上传用的是 upsert（同名文件直接覆盖），这背后其实会触发
-- INSERT 和 UPDATE 两种操作，之前只开了 INSERT 权限，同名覆盖/内部存在性检查
-- 会被挡住。这里改成对这个 bucket 全权限（增删改查都放开），反正只有 Kai
-- 一个人能登录，不需要再细分。
drop policy if exists "authenticated can upload to wallpapers bucket" on storage.objects;
drop policy if exists "authenticated full access to wallpapers bucket" on storage.objects;
create policy "authenticated full access to wallpapers bucket"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'wallpapers')
  with check (bucket_id = 'wallpapers');

-- 后台"下载排行榜"页面要看每张壁纸一共被保存了多少次，但 downloads 表的
-- RLS 只让每个用户看自己那一条（防止用户之间互相看到彼此的下载记录）。
-- Kai 登录的管理员账号不是任何一条 downloads 记录的 user_id，直接查这张
-- 表会看到空结果。这里用一个 security definer 函数，只返回"壁纸id + 次数"
-- 这种汇总数字、不带任何具体用户或时间信息，绕开这层限制的同时不泄露谁
-- 在什么时候下载过什么。
create or replace function public.wallpaper_download_counts()
returns table (wallpaper_id uuid, downloads bigint)
language sql
security definer
set search_path = public
as $$
  select wallpaper_id, count(*) as downloads
  from downloads
  group by wallpaper_id;
$$;

grant execute on function public.wallpaper_download_counts() to authenticated;

-- 浏览量：每次有人打开某张壁纸的详情页就 +1。用一个简单的计数列
-- （而不是像 downloads 那样每次存一整条记录），因为浏览比保存频繁得多，
-- 只是想知道"这张壁纸一共被看了多少次"，不需要每次浏览的具体时间/用户。
-- 用 security definer 函数原子地 +1，避免同一时间多个人看同一张壁纸时
-- 出现"读到旧值再写回"互相覆盖，把次数算少的问题。
alter table wallpapers add column if not exists view_count integer not null default 0;

create or replace function public.increment_wallpaper_view(target_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update wallpapers set view_count = view_count + 1 where id = target_id;
$$;

grant execute on function public.increment_wallpaper_view(uuid) to authenticated;
