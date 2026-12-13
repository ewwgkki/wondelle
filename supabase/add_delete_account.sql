-- 应用内"删除账号"（Google Play 强制要求：能注册账号的应用必须提供）。
-- 登录用户调用 delete_my_account() 只能删掉自己：函数用 security definer 才有权限
-- 动 auth.users，但删的永远是 auth.uid()（调用者本人），调用者没法指定别人的 id。
--
-- 删 auth.users 这一行，下面这些会跟着一起级联删除：
--   favorites / downloads / purchases / user_entitlements / wallpaper_unlocks
-- contact_messages 的外键是 on delete set null（留言会变成匿名残留），所以
-- 这里先显式删掉——留言正文可能含个人信息，"删除账号"应当连它一起删。
--
-- 管理员账号（admin_users 白名单里的）拒绝在 app 里删除，免得误点一下把后台
-- 登录权限一起级联删了。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run。可以安全地重复跑。

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;

  if exists (select 1 from admin_users where user_id = uid) then
    raise exception 'admin accounts cannot be deleted from the app';
  end if;

  delete from contact_messages where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
