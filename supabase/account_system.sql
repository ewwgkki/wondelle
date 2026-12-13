-- 账号系统：给后台以后要展示的"已注册用户数"统计加一个安全的读取入口。
-- auth.users 本身不对普通/管理员登录开放直接查询权限（Supabase 出于安全默认锁住），
-- 用 security definer 函数只返回汇总数字，不泄露任何邮箱或具体用户身份——
-- 跟 supabase/admin_policies.sql 里 wallpaper_download_counts() 是同一个模式。
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

create or replace function public.registered_user_stats()
returns table (total_registered bigint, new_today bigint)
language sql
security definer
set search_path = public
as $$
  select
    count(*) filter (where not is_anonymous) as total_registered,
    count(*) filter (where not is_anonymous and created_at::date = current_date) as new_today
  from auth.users;
$$;

grant execute on function public.registered_user_stats() to authenticated;
