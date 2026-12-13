-- 后台"用户"子页面要用的两个函数：注册用户名单、付费用户名单。跟
-- registered_user_count/wallpaper_favorite_counts 走的是同一套模式——函数
-- 自己检查 admin_users 白名单，非管理员调用只拿到空结果，不靠 grant 把人
-- 挡在外面。auth.users 是受保护的系统表，前端的 anon key 查不到，所以也
-- 必须走 security definer 函数，不能直接 select。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run（依赖 admin_users.sql、
-- add_purchase_entitlements.sql、internal_testers.sql 都已经跑过——
-- admin_paid_users() 要查 internal_testers 这张表）

create or replace function public.admin_registered_users()
returns table (user_id uuid, email text, created_at timestamptz)
language sql
security definer
set search_path = public
as $$
  select u.id, u.email, u.created_at
  from auth.users u
  where u.is_anonymous = false
    and exists (select 1 from admin_users where user_id = auth.uid())
  order by u.created_at desc;
$$;

grant execute on function public.admin_registered_users() to authenticated;

-- 2026-10-10：加了 is_tester 列（internal_testers.sql 引入了那张表之后）——
-- 后台"付费用户"列表要能分清"真付费"和"内部测试账号自动发的权益"，不然
-- 看收入/付费人数会被测试账号混进去。返回类型变了（多了一列），
-- create or replace 对已有函数改不了返回类型，所以先 drop 一次——这个文件
-- 以后还能放心重复跑，不会再因为这个报错。
drop function if exists public.admin_paid_users();
create or replace function public.admin_paid_users()
returns table (
  user_id uuid,
  email text,
  credits_purchased integer,
  credits_used integer,
  full_unlock_before date,
  is_tester boolean
)
language sql
security definer
set search_path = public
as $$
  select
    u.id,
    u.email,
    ue.credits_purchased,
    ue.credits_used,
    ue.full_unlock_before,
    exists (select 1 from internal_testers it where it.email = u.email) as is_tester
  from user_entitlements ue
  join auth.users u on u.id = ue.user_id
  where (ue.credits_purchased > 0 or ue.full_unlock_before is not null)
    and exists (select 1 from admin_users where user_id = auth.uid())
  order by u.created_at desc;
$$;

grant execute on function public.admin_paid_users() to authenticated;
