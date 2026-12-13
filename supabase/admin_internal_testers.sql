-- 后台"用户"页面管理 VIP / 内部测试名单用的三个函数：查名单、加邮箱、移除
-- 邮箱。internal_testers 表本身仍然不开任何 RLS policy（见
-- internal_testers.sql）——前端只能通过这几个 security definer 函数碰它，
-- 函数自己检查 admin_users 白名单，跟 admin_user_lists.sql 是同一套模式。
--
-- 发权益这件事不在这里重新实现：加邮箱就是往 internal_testers 插一行，
-- internal_testers.sql 里的两个触发器（先加名单后注册 / 先注册后加名单）
-- 照常兜底。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run（依赖 admin_users.sql、
-- add_purchase_entitlements.sql、internal_testers.sql 都已经跑过）

create or replace function public.admin_list_internal_testers()
returns table (
  email text,
  note text,
  added_at timestamptz,
  is_registered boolean
)
language sql
security definer
set search_path = public
as $$
  select
    it.email,
    it.note,
    it.added_at,
    exists (
      select 1 from auth.users u where u.email = it.email and u.is_anonymous = false
    ) as is_registered
  from internal_testers it
  where exists (select 1 from admin_users where user_id = auth.uid())
  order by it.added_at desc;
$$;

grant execute on function public.admin_list_internal_testers() to authenticated;

-- 加一个邮箱进名单。邮箱统一 trim + 转小写再存——auth.users 里的邮箱
-- Supabase 一律存小写，触发器是按字面相等比较的，这里不归一化的话后台
-- 输入 "Foo@Gmail.com" 就永远对不上。返回 true = 这个邮箱已经有注册账号，
-- 权益当场生效；false = 还没注册，等对方用这个邮箱注册时由触发器自动发。
-- 重复添加同一个邮箱不报错，只更新备注。
create or replace function public.admin_add_internal_tester(p_email text, p_note text default null)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
  v_note text := nullif(trim(coalesce(p_note, '')), '');
  v_user_id uuid;
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception '只有后台管理员可以修改 VIP / 内部测试名单';
  end if;

  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception '邮箱格式不对：%', coalesce(p_email, '');
  end if;

  insert into internal_testers (email, note)
  values (v_email, v_note)
  on conflict (email) do update set note = excluded.note;

  -- 新插入时 on_internal_tester_added 触发器已经发过一次；这里再显式调一次
  -- 是为了覆盖"邮箱早就在名单里（on conflict 分支，触发器不跑）"的情况，
  -- grant_tester_entitlement 本身幂等，多调一次没有副作用。
  select id into v_user_id from auth.users where email = v_email and is_anonymous = false;
  if v_user_id is not null then
    perform grant_tester_entitlement(v_user_id);
    return true;
  end if;
  return false;
end;
$$;

grant execute on function public.admin_add_internal_tester(text, text) to authenticated;

-- 从名单移除，并收回靠名单拿到的全部解锁。full_unlock_before 这个字段分不出
-- "真买的"和"名单发的"，所以用 purchases 表判断：这个账号有过 unlock_all /
-- upgrade_to_all 的真实购买记录就不动它，没有才清空。额度包
-- （credits_purchased）和已经单张解锁的壁纸都不受影响。
create or replace function public.admin_remove_internal_tester(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(trim(p_email));
begin
  if not exists (select 1 from admin_users where user_id = auth.uid()) then
    raise exception '只有后台管理员可以修改 VIP / 内部测试名单';
  end if;

  -- 名单里手动用 SQL 插过的旧行可能没转小写，两种写法都删。
  delete from internal_testers where email = v_email or email = p_email;

  update user_entitlements ue
  set full_unlock_before = null
  from auth.users u
  where u.id = ue.user_id
    and u.email = v_email
    and not exists (
      select 1 from purchases p
      where p.user_id = ue.user_id
        and p.product_id in ('unlock_all', 'upgrade_to_all')
    );
end;
$$;

grant execute on function public.admin_remove_internal_tester(text) to authenticated;
