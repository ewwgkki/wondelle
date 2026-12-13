-- 一天 = 一个故事 + 一组图（2026-11-07，接在 multi_wallpaper_per_day.sql 之后跑）。
--
-- multi_wallpaper_per_day.sql 让一天可以有多行壁纸。Kai 看过样稿后定下来的
-- 用法是：同一天的几行是"一组"，共用同一份标题/故事/分类（每行各存一份，
-- 后台保存时整组一起写），图片各不相同。所以：
--   - 拖拽排序挪的是"整组"：后台图库一天只显示一行，拖动它就是让这一组
--     跟别的组交换日期，组内几张图的顺序不变。
--   - 组内顺序（哪张是今日页默认显示的第 1 张）由 reorder_day 单独调整。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run。可以重复跑。
-- 依赖 multi_wallpaper_per_day.sql 已经跑过（day_order 列、deferrable 唯一
-- 约束、自动排序号的触发器都在那个文件里）。

-- dragged_id / target_id：两组里各自任意一行的 id（后台传的是每组第一张）。
-- 按日期从新到旧排出两组之间（含两端）的所有日期，像 dnd-kit 的 arrayMove
-- 一样把被拖的那组挪到目标位置，其余各组依次顺移，每组整体换到新日期。
create or replace function public.reorder_wallpaper(dragged_id uuid, target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d_date date;
  t_date date;
  dates date[];
  new_dates date[];
  n integer;
  i integer;
  j integer;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  select date into d_date from wallpapers where id = dragged_id;
  if d_date is null then
    raise exception 'wallpaper % not found', dragged_id;
  end if;
  select date into t_date from wallpapers where id = target_id;
  if t_date is null then
    raise exception 'wallpaper % not found', target_id;
  end if;
  if d_date = t_date then
    return;
  end if;

  select array_agg(distinct_date order by distinct_date desc) into dates
  from (
    select distinct date as distinct_date from wallpapers
    where date between least(d_date, t_date) and greatest(d_date, t_date)
  ) s;

  n := array_length(dates, 1);
  i := array_position(dates, d_date);
  j := array_position(dates, t_date);

  -- new_dates[k] = 挪动之后排在第 k 个位置的那一组，原来在哪一天。
  new_dates := dates[1:i - 1] || dates[i + 1:n];
  new_dates := new_dates[1:j - 1] || d_date || new_dates[j:n - 1];

  perform set_config('wondelle.manual_day_order', 'on', true);
  set constraints wallpapers_date_day_order_key deferred;

  -- 先全部挪到一个临时的"负一万天"偏移，再一次性落到目标日期——直接
  -- 一组一组改的话，某一组可能被改到一个还没腾出来的日期上，然后被下一步
  -- 按日期选中、再挪一次。
  update wallpapers set date = date - 10000 where date = any(dates);
  for k in 1..n loop
    update wallpapers set date = dates[k] where date = new_dates[k] - 10000;
  end loop;

  perform set_config('wondelle.manual_day_order', 'off', true);
end;
$$;

grant execute on function public.reorder_wallpaper(uuid, uuid) to authenticated;

-- 调整一组内部的顺序：p_ids 按新顺序排好，第一个变成 day_order = 1。
-- 要求 p_ids 恰好是同一天的全部壁纸，避免误把别的日子的行挪过来。
create or replace function public.reorder_day(p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_date date;
  v_dates integer;
  v_total integer;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;
  if p_ids is null or array_length(p_ids, 1) is null then
    return;
  end if;

  select min(date), count(distinct date) into v_date, v_dates
  from wallpapers where id = any(p_ids);
  if v_dates <> 1 then
    raise exception 'reorder_day: ids must all belong to one day';
  end if;
  select count(*) into v_total from wallpapers where date = v_date;
  if v_total <> array_length(p_ids, 1) then
    raise exception 'reorder_day: ids must be every wallpaper on %', v_date;
  end if;

  perform set_config('wondelle.manual_day_order', 'on', true);
  set constraints wallpapers_date_day_order_key deferred;
  for k in 1..array_length(p_ids, 1) loop
    update wallpapers set day_order = k where id = p_ids[k];
  end loop;
  perform set_config('wondelle.manual_day_order', 'off', true);
end;
$$;

grant execute on function public.reorder_day(uuid[]) to authenticated;
