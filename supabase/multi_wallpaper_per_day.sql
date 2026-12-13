-- 一天可以发不止一张壁纸（2026-11-07）。
--
-- 之前 wallpapers.date 有唯一约束，"每天一条"是数据库层面的硬规则，拖拽
-- 排序（reorder_wallpaper）也是建立在这个前提上的。这里改成：
--   - 新增 day_order 列：当天第几张，1 = 今日页默认显示的第一张。
--   - 唯一约束从 (date) 换成 (date, day_order)。设成 deferrable，让下面的
--     拖拽排序函数可以在一个事务里先把几行的位置互相轮换，最后再统一检查。
--   - 触发器：新插入一行、或者改了某一行的日期时，如果目标日期上这个
--     day_order 已经被占了，自动排到当天最后一张（max + 1）。所以后台上传
--     表单、编辑页改日期、scripts/publish-batch.mjs 都不需要自己算序号——
--     往已经有内容的日期上发，就是"当天再加一张"。
--   - reorder_wallpaper 改成按"列表位置"轮换：被拖动的那张和中间跨过的
--     那些，互相轮换 (date, day_order) 这一对值。每天有几张这个"排期形状"
--     保持不变，只是哪张内容放在哪个位置变了；每天都只有一张时，效果跟
--     原来按日期轮换完全一样。
--
-- 列表顺序（App 的「往日」、后台的图库、详情页左右滑动都按这个）：
--   date 从新到旧，同一天内 day_order 从小到大。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run。可以重复跑。
-- 依赖 admin_users.sql 已经跑过（reorder_wallpaper 检查管理员身份）。
--
-- 上线顺序很重要：跑完这个文件 → 部署新版后台 → 发 App 的 OTA 更新 →
-- 之后才在某一天发第二张。还没收到 OTA 的老版本 App 是按"一天只有一行"
-- 查数据的，某天真的出现两行时，老版本的今日页会加载失败。

alter table wallpapers add column if not exists day_order integer not null default 1;

alter table wallpapers drop constraint if exists wallpapers_date_key;
alter table wallpapers drop constraint if exists wallpapers_date_day_order_key;
alter table wallpapers
  add constraint wallpapers_date_day_order_key unique (date, day_order)
  deferrable initially immediate;

create or replace function public.assign_wallpaper_day_order()
returns trigger
language plpgsql
as $$
begin
  -- reorder_wallpaper 自己精确地安排每一行的位置，这里不能插手。
  if coalesce(current_setting('wondelle.manual_day_order', true), '') = 'on' then
    return new;
  end if;

  if tg_op = 'UPDATE' and new.date = old.date then
    return new;
  end if;

  if exists (
    select 1 from wallpapers
    where date = new.date and day_order = new.day_order and id <> new.id
  ) then
    select coalesce(max(day_order), 0) + 1 into new.day_order
    from wallpapers
    where date = new.date and id <> new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists wallpapers_assign_day_order on wallpapers;
create trigger wallpapers_assign_day_order
  before insert or update of date on wallpapers
  for each row
  execute function public.assign_wallpaper_day_order();

-- 旧版本是 (dragged_id uuid, target_date date)，参数变了，先删掉旧的。
drop function if exists public.reorder_wallpaper(uuid, date);

-- dragged_id：被拖动的那张；target_id：拖放目标位置上原本那张。
create or replace function public.reorder_wallpaper(dragged_id uuid, target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d_date date;
  d_order integer;
  t_date date;
  t_order integer;
  lo_date date;
  lo_neg integer;
  hi_date date;
  hi_neg integer;
  ids uuid[];
  dates date[];
  orders integer[];
  new_ids uuid[];
  n integer;
  i integer;
  j integer;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  select date, day_order into d_date, d_order from wallpapers where id = dragged_id;
  if d_date is null then
    raise exception 'wallpaper % not found', dragged_id;
  end if;
  select date, day_order into t_date, t_order from wallpapers where id = target_id;
  if t_date is null then
    raise exception 'wallpaper % not found', target_id;
  end if;
  if dragged_id = target_id then
    return;
  end if;

  -- 列表顺序 = (date, -day_order) 从大到小。取两张之间（含两端）的所有行。
  if (d_date, -d_order) < (t_date, -t_order) then
    lo_date := d_date; lo_neg := -d_order; hi_date := t_date; hi_neg := -t_order;
  else
    lo_date := t_date; lo_neg := -t_order; hi_date := d_date; hi_neg := -d_order;
  end if;

  select
    array_agg(id order by date desc, day_order asc),
    array_agg(date order by date desc, day_order asc),
    array_agg(day_order order by date desc, day_order asc)
  into ids, dates, orders
  from wallpapers
  where (date, -day_order) >= (lo_date, lo_neg)
    and (date, -day_order) <= (hi_date, hi_neg);

  n := array_length(ids, 1);
  i := array_position(ids, dragged_id);
  j := array_position(ids, target_id);

  -- 跟前端 dnd-kit 的 arrayMove 一样：把第 i 个拿出来，插到第 j 个位置。
  new_ids := ids[1:i - 1] || ids[i + 1:n];
  new_ids := new_ids[1:j - 1] || dragged_id || new_ids[j:n - 1];

  perform set_config('wondelle.manual_day_order', 'on', true);
  set constraints wallpapers_date_day_order_key deferred;

  for k in 1..n loop
    update wallpapers set date = dates[k], day_order = orders[k] where id = new_ids[k];
  end loop;

  perform set_config('wondelle.manual_day_order', 'off', true);
end;
$$;

grant execute on function public.reorder_wallpaper(uuid, uuid) to authenticated;
