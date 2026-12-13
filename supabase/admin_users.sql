-- 后台管理员账号白名单：只有在这张表里的账号才算"后台管理员"。
--
-- 背景：wallpapers 表的写权限、几个统计函数，之前都是简单地对
-- "to authenticated"（任何登录过的账号）开放，注释写的是"只有 Kai 一个人
-- 能登录，不需要再细分"——账号系统上线之前这个假设是对的，但现在 App 里
-- 任何用户注册了真实账号、甚至只是打开 App（会自动建一个匿名账号）都会
-- 拿到 role 是 authenticated 的登录状态，跟 Kai 的管理员账号在这一层完全
-- 分不出来。这张表就是用来分清楚"这个账号是不是真的管理员"。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → 把下面 insert 语句里的
-- 邮箱换成你登录 admin 后台用的那个邮箱 → Run

create table if not exists admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table admin_users enable row level security;

-- 只允许查自己是不是在表里，不会把整个管理员名单暴露给别人。
drop policy if exists "users can check their own admin status" on admin_users;
create policy "users can check their own admin status"
  on admin_users for select
  to authenticated
  using (user_id = auth.uid());

-- 把你的管理员账号加进白名单——换成你登录 admin 后台用的邮箱。用 do 块包
-- 一层是为了后面的保险丝能拿到同一个邮箱变量，检查的是"这个邮箱确实进
-- 白名单了"，而不是"表里随便有没有行"——后者在加第二个管理员、邮箱打错
-- 的场景下会因为表里已经有 Kai 自己那一行而误判成功，静默漏掉这次 insert。
do $$
declare
  admin_email text := 'REPLACE_WITH_YOUR_ADMIN_LOGIN_EMAIL';
begin
  insert into admin_users (user_id)
  select id from auth.users where email = admin_email
  on conflict do nothing;

  -- 保险丝：如果这个邮箱没有变成白名单里的一行（邮箱没换、大小写不对、或
  -- 这个邮箱在 auth.users 里根本不存在——先在 admin 后台登录过一次、或在
  -- Supabase 后台 Authentication → Users 里手动建过账号），直接报错，逼着
  -- 在继续之前先把邮箱填对。不报错的话，再跑
  -- restrict_wallpaper_writes_to_admin.sql 就会把所有账号的写权限都收回，
  -- 且没有任何管理员能在后台把自己加回来。
  if not exists (
    select 1 from admin_users au join auth.users u on u.id = au.user_id where u.email = admin_email
  ) then
    raise exception '没有把 % 加进管理员白名单——检查这个邮箱是不是跟你登录 admin 后台用的邮箱一字不差（包括大小写），并且这个邮箱已经在 auth.users 里存在', admin_email;
  end if;
end $$;
