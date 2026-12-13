-- "Contact Wondelle"（About 页面里的留言框）写入这里。普通登录用户（含匿名
-- 会话）只能写，看不到自己写过的、也看不到别人的——只有 admin_users 白名单
-- 里的账号（跟 wallpapers/app_releases 那套是同一个模式）能读，对应 admin
-- 后台新增的"留言"页面。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run（依赖 admin_users.sql
-- 已经跑过）。这个文件可以安全地重复跑。

create table if not exists contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table contact_messages enable row level security;

-- "to authenticated" 也覆盖匿名会话（跟 favorites/downloads 表是同一个思路）——
-- 不用先注册账号才能留言。
drop policy if exists "users can send a contact message" on contact_messages;
create policy "users can send a contact message"
  on contact_messages for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "admin can read contact messages" on contact_messages;
create policy "admin can read contact messages"
  on contact_messages for select
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()));

-- 处理完的留言删掉，避免这张表无限堆积、admin 后台的列表越看越乱。
drop policy if exists "admin can delete contact messages" on contact_messages;
create policy "admin can delete contact messages"
  on contact_messages for delete
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()));
