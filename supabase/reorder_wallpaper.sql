-- 后台"拖动排序"功能背后的实现：排期就是 wallpapers.date 这一列本身（唯一
-- 约束、不能有两条内容同一天），没有单独的排序号字段。拖动一张卡片到新
-- 位置，本质是把它和中间跨过的那些卡片的日期做一次"轮换"，让整个列表
-- 继续保持"每天一条、没有空档"这个不变量。
--
-- 这个轮换用一个数据库函数一次性、原子性地做完，而不是从浏览器发好几个
-- 分开的 update 请求——分开发的话，如果中途网络断了或者页面刷新，日期
-- 可能卡在一个临时值上，或者两条内容日期重复，得手动去后台修。
--
-- 依赖 admin_users 这张表（见 admin_users.sql）判断调用者是不是管理员，
-- 必须先跑那个文件。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run
-- dragged_id：被拖动的那条内容的 id
-- target_date：拖放目标位置原本那条内容的日期（客户端算好传进来）

create or replace function reorder_wallpaper(dragged_id uuid, target_date date)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  old_date date;
  r record;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  select date into old_date from wallpapers where id = dragged_id;
  if old_date is null then
    raise exception 'wallpaper % not found', dragged_id;
  end if;
  if old_date = target_date then
    return;
  end if;

  -- 先把被拖动的这条挪到一个不会撞车的临时日期，给下面的轮换腾地方——
  -- date 上有唯一约束，且不是 deferrable 的，所以不能指望循环换位不撞车，
  -- 得先空出一个位置。
  update wallpapers set date = '9999-12-31' where id = dragged_id;

  if old_date < target_date then
    -- 日期往后挪（排到更晚的位置）：old_date 和 target_date 之间的每一条，
    -- 日期都往前挪一天。按日期从小到大处理，这样每一步要写入的日期，
    -- 都已经在上一步被腾空了。
    for r in
      select id, date from wallpapers
      where date > old_date and date <= target_date
      order by date asc
    loop
      update wallpapers set date = r.date - 1 where id = r.id;
    end loop;
  else
    -- 日期往前挪（排到更早的位置）：镜像逻辑，按日期从大到小处理。
    for r in
      select id, date from wallpapers
      where date >= target_date and date < old_date
      order by date desc
    loop
      update wallpapers set date = r.date + 1 where id = r.id;
    end loop;
  end if;

  update wallpapers set date = target_date where id = dragged_id;
end;
$$;

grant execute on function reorder_wallpaper(uuid, date) to authenticated;
