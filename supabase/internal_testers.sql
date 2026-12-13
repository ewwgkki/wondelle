-- 内部测试账号：Kai 自己往 internal_testers 表里插 email（纯手动，没有任何
-- RLS 读写策略——这张表只能在 SQL Editor 里以 service role 身份维护，App/
-- 前端任何身份都查不到、改不了），这些人用同一个邮箱注册真实账号时，自动
-- 按"买过 unlock_all"处理——复用 user_entitlements.full_unlock_before 这同
-- 一个字段，can_download_original（原图下载）和 isAdFree（去广告）都已经
-- 只看这个字段是否非空，不用再加别的判断。
--
-- 用法：
--   1. Supabase 后台 → SQL Editor → 粘贴全部内容 → Run
--   2. 加测试账号：insert into internal_testers (email) values ('tester@example.com');
--   3. 这个邮箱不管是已经注册过、还是之后才注册，都会自动拿到权益——两个
--      方向都有触发器兜底，谁先谁后都行。

create table if not exists internal_testers (
  email text primary key,
  added_at timestamptz not null default now(),
  note text
);

alter table internal_testers enable row level security;
-- 不开任何 select/insert policy——这张表只通过 service role（SQL Editor）
-- 维护，前端任何身份都查不到、改不了。

-- 真正发权益的地方。幂等：已经有 full_unlock_before（比如真买过）就不覆盖，
-- 没有才补上——不会把真实购买记录弄乱，也不会因为触发器重复跑而出问题。
create or replace function public.grant_tester_entitlement(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into user_entitlements (user_id, full_unlock_before)
  values (p_user_id, current_date)
  on conflict (user_id) do update
    set full_unlock_before = coalesce(user_entitlements.full_unlock_before, excluded.full_unlock_before);
end;
$$;

-- 场景一：internal_testers 里已经有这个 email，用户之后才用它注册——
-- auth.users 的 is_anonymous 从 true 变 false（即注册那一刻）触发。
create or replace function public.handle_tester_registration()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_anonymous = false and new.email is not null
     and exists (select 1 from internal_testers where email = new.email) then
    perform grant_tester_entitlement(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_tester_check on auth.users;
create trigger on_auth_user_tester_check
  after insert or update of email, is_anonymous on auth.users
  for each row
  execute function public.handle_tester_registration();

-- 场景二：用户已经注册过了，Kai 之后才把这个 email 加进 internal_testers——
-- 插入名单时反过来查一次 auth.users，补发权益。
create or replace function public.handle_tester_added()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
begin
  select id into v_user_id from auth.users where email = new.email and is_anonymous = false;
  if v_user_id is not null then
    perform grant_tester_entitlement(v_user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists on_internal_tester_added on internal_testers;
create trigger on_internal_tester_added
  after insert on internal_testers
  for each row
  execute function public.handle_tester_added();
