-- 压缩质量改成后台可调，不用改代码/重新部署就能调"浏览"和"免费下载"两档的
-- 清晰度（2026-10-02 这两个值从 32%/50% 调到 34%/56% 之后，Kai 想要以后
-- 能直接在后台界面改，不用每次都找 Claude Code 改代码）。
--
-- 单行表（id 固定为 true，靠 check 保证永远只有一行，这是 Postgres 里常见
-- 的"全局配置单行表"写法）存两个 JPEG 质量参数。这张表/这行数据要是被
-- 意外清空，读取方（admin 网页表单 + scripts/ 下的发布/回填脚本）会退回
-- 代码里写死的默认值，不会因为读不到配置就直接崩掉或者用 undefined 质量
-- 调用 sharp/Canvas。
--
-- 宽度（485px）没做成可配——那是解码性能和存储布局的决定，不是 Kai 要调的
-- "清晰度"这个旋钮，继续留在代码里当常量。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run
-- 前置条件：admin_users.sql 已经跑过（这里的 RLS 复用同一套管理员判断）。

create table compression_settings (
  id boolean primary key default true,
  display_jpeg_quality integer not null default 34 check (display_jpeg_quality between 1 and 100),
  preview_jpeg_quality integer not null default 56 check (preview_jpeg_quality between 1 and 100),
  updated_at timestamptz not null default now(),
  check (id)
);

insert into compression_settings (id) values (true);

alter table compression_settings enable row level security;

-- 跟 wallpapers 表一样，只有 admin_users 白名单里的账号能读/改——这两个数字
-- 不算敏感信息，但也没理由对所有登录账号（包括 App 里普通用户的匿名会话）
-- 开放。
drop policy if exists "admin can read compression_settings" on compression_settings;
create policy "admin can read compression_settings"
  on compression_settings for select
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()));

drop policy if exists "admin can update compression_settings" on compression_settings;
create policy "admin can update compression_settings"
  on compression_settings for update
  to authenticated
  using (exists (select 1 from admin_users where user_id = auth.uid()))
  with check (exists (select 1 from admin_users where user_id = auth.uid()));
