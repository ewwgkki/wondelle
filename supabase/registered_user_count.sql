-- 统计"真正注册"（非匿名）用户数：每次打开 App 都会自动建一个匿名账号，
-- 点了"注册"才会把匿名账号升级成邮箱账号，所以不能直接数 auth.users 总
-- 行数。auth.users 是受保护的系统表，前端的 anon key 查不到，所以用一个
-- 数据库函数在里面跑这个统计，只往外返回一个数字，不暴露任何用户的具体
-- 数据。依赖 admin_users 这张表（见 admin_users.sql），必须先跑那个文件。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

create or replace function registered_user_count()
returns integer
language sql
security definer
set search_path = public
as $$
  select case
    when exists (select 1 from admin_users where user_id = auth.uid())
    then (select count(*)::integer from auth.users where is_anonymous = false)
    else null
  end;
$$;

grant execute on function registered_user_count() to authenticated;
