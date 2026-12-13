-- 点赞 + 分享计数（2026-11-10）。
--
-- 点赞：每个用户（包括 App 自动创建的匿名身份——一台设备一个）对每张图
-- 最多一个赞，可以取消。likes 表记"谁赞了哪张"，App 用它判断按钮该不该
-- 亮；wallpapers.like_count 是这张图一共多少赞，由下面的触发器跟 likes
-- 同步维护，App 直接读这一列显示数字，不用每次去数 likes。
--
-- 分享：只记次数（wallpapers.share_count），跟 view_count 一样用一个
-- security definer 函数 +1。"点了分享、分享面板成功弹出"就算一次——手机
-- 不会告诉 App 对方是否真的收到。分享按钮本身随 1.0.3 安装包一起上线，
-- 这里先把计数准备好。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run。可以重复跑。

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  wallpaper_id uuid not null references public.wallpapers(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, wallpaper_id)
);

alter table public.likes enable row level security;
-- Supabase 一般会自动给新表授权；这里显式写上，不依赖那个默认设置。
grant select, insert, delete on public.likes to authenticated;

-- 跟 favorites 一样：每个人只能看到、增删自己的赞。别人赞了多少只能通过
-- wallpapers.like_count 看到总数，看不到是谁赞的。
drop policy if exists "users manage their own likes" on public.likes;
create policy "users manage their own likes"
  on public.likes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.wallpapers add column if not exists like_count integer not null default 0;
alter table public.wallpapers add column if not exists share_count integer not null default 0;

-- security definer：普通用户对 wallpapers 没有写权限（只有管理员能改），
-- 触发器得用函数所有者的权限去更新计数。
create or replace function public.sync_wallpaper_like_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update wallpapers set like_count = like_count + 1 where id = new.wallpaper_id;
    return new;
  else
    update wallpapers set like_count = greatest(like_count - 1, 0) where id = old.wallpaper_id;
    return old;
  end if;
end;
$$;

drop trigger if exists likes_sync_wallpaper_count on public.likes;
create trigger likes_sync_wallpaper_count
  after insert or delete on public.likes
  for each row
  execute function public.sync_wallpaper_like_count();

-- 重复跑时把计数校正成 likes 表的真实数量（第一次跑时全是 0）。
update public.wallpapers w
set like_count = coalesce((select count(*) from public.likes l where l.wallpaper_id = w.id), 0)
where w.like_count is distinct from coalesce((select count(*) from public.likes l where l.wallpaper_id = w.id), 0);

create or replace function public.record_wallpaper_share(target_id uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update wallpapers set share_count = share_count + 1 where id = target_id;
$$;

grant execute on function public.record_wallpaper_share(uuid) to authenticated;
