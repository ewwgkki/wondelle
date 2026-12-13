-- 内购权益的数据表。三张表都只有 Edge Function（service role）或
-- unlock_wallpaper()（security definer，见 add_purchase_entitlements.sql
-- 里紧跟着的另一个文件/迁移）能写，普通登录用户的会话只能读自己那一份——
-- 跟 admin_users 那套"数据库自己查权限"是同一个思路，不是新模式。
-- 详见 docs/superpowers/specs/2026-09-17-original-quality-unlock-design.md。
--
-- 用法：Supabase 后台 → SQL Editor → 粘贴全部内容 → Run

create table purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id text not null,              -- 'unlock_30' | 'unlock_all' | 'upgrade_to_all'
  purchase_token text not null unique,   -- Google Play 的购买凭证；唯一约束=校验天然幂等
  platform text not null default 'google_play',
  verified_at timestamptz not null default now(),
  raw_response jsonb                     -- Google 校验接口的原始返回，方便日后排查退款/异议
);

create table user_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credits_purchased integer not null default 0,
  credits_used integer not null default 0,
  full_unlock_before date                -- 买 unlock_all/upgrade_to_all 之后才会有值
);

create table wallpaper_unlocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  wallpaper_id uuid not null references wallpapers(id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, wallpaper_id)
);

alter table purchases enable row level security;
alter table user_entitlements enable row level security;
alter table wallpaper_unlocks enable row level security;

drop policy if exists "users can view their own purchases" on purchases;
create policy "users can view their own purchases"
  on purchases for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "users can view their own entitlements" on user_entitlements;
create policy "users can view their own entitlements"
  on user_entitlements for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "users can view their own unlocks" on wallpaper_unlocks;
create policy "users can view their own unlocks"
  on wallpaper_unlocks for select
  to authenticated
  using (user_id = auth.uid());

-- 这张壁纸能不能下原图（永远查当前登录用户，不接受调用方传别的 user_id，
-- 不然任何登录用户都能顺手查到别人解锁了哪些壁纸）：已经单独解锁过，或者
-- 账号买过 unlock_all/upgrade_to_all。security definer 是因为要跨用户读
-- wallpaper_unlocks/user_entitlements 都只允许读自己的——这个函数本身只
-- 返回一个 true/false，不泄露别的数据。
-- 2026-10-10：full_unlock_before 原来还要求 w.date <= full_unlock_before，
-- 即"只解锁购买那一刻已存在的壁纸"——跟 2026-09-17 spec 里写的一致，但
-- Kai 自己用账号测试后发现这个边界反直觉（买了"全部解锁"之后新发布的壁纸
-- 还是拿到压缩版），改成真正的永久解锁：买过就不再看壁纸发布日期。这个列
-- 继续叫 full_unlock_before，只是不再是"日期上界"的意思，单纯当"买过"的
-- 标记用，暂不改列名。
create or replace function public.can_download_original(p_wallpaper_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select
    exists(
      select 1 from wallpaper_unlocks
      where user_id = auth.uid() and wallpaper_id = p_wallpaper_id
    )
    or exists(
      select 1 from user_entitlements ue
      where ue.user_id = auth.uid()
        and ue.full_unlock_before is not null
    );
$$;

grant execute on function public.can_download_original(uuid) to authenticated;

-- 花一个额度解锁一张壁纸的原图。原子操作：锁自己的 user_entitlements 行、
-- 确认还有额度、插入解锁记录（已经解锁过就是 no-op，不会重复扣额度）、
-- 扣额度只在真正新插入时才做。返回花完之后剩余的额度数，App 不用再单独
-- 查一次。只有登录用户能调用，只能花自己的额度（auth.uid() 取代任何传参
-- 的 user_id，调用方没法帮别人花额度）。
create or replace function public.unlock_wallpaper(p_wallpaper_id uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_purchased integer;
  v_used integer;
  v_inserted integer;
begin
  if v_user_id is null then
    raise exception '需要登录才能解锁';
  end if;

  select credits_purchased, credits_used into v_purchased, v_used
  from user_entitlements
  where user_id = v_user_id
  for update;

  if not found then
    raise exception '这个账号还没有买过任何解锁额度';
  end if;

  insert into wallpaper_unlocks (user_id, wallpaper_id)
  values (v_user_id, p_wallpaper_id)
  on conflict (user_id, wallpaper_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted > 0 then
    if v_used >= v_purchased then
      -- 插入已经生效，但没有额度——回滚这次解锁,不允许透支。
      delete from wallpaper_unlocks where user_id = v_user_id and wallpaper_id = p_wallpaper_id;
      raise exception '原图解锁额度已用完';
    end if;
    update user_entitlements set credits_used = credits_used + 1 where user_id = v_user_id;
    v_used := v_used + 1;
  end if;

  return v_purchased - v_used;
end;
$$;

grant execute on function public.unlock_wallpaper(uuid) to authenticated;

-- Google 校验通过之后，原子地"记一笔购买 + 发权益"。purchase_token 的唯一约束
-- 通过 on conflict do nothing 变成真正的幂等闸门（同一个 token 并发/重试都只会
-- 生效一次）；credits_purchased 用 on conflict do update ... = 旧值 + 30，
-- Postgres 对同一行的并发 upsert 会自动排队，效果等价于 unlock_wallpaper()
-- 里用的 for update 锁，不需要另外加锁。返回 true 表示这次调用真正发了权益，
-- false 表示这个 token 已经处理过（调用方据此照样回 200，只是不重复发）。
create or replace function public.record_verified_purchase(
  p_user_id uuid,
  p_product_id text,
  p_purchase_token text,
  p_raw jsonb
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
begin
  insert into purchases (user_id, product_id, purchase_token, raw_response)
  values (p_user_id, p_product_id, p_purchase_token, p_raw)
  on conflict (purchase_token) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return false;
  end if;

  if p_product_id = 'unlock_30' then
    insert into user_entitlements (user_id, credits_purchased)
    values (p_user_id, 30)
    on conflict (user_id) do update
      set credits_purchased = user_entitlements.credits_purchased + 30;
  else
    -- unlock_all / upgrade_to_all — both grant a full unlock as of today.
    insert into user_entitlements (user_id, full_unlock_before)
    values (p_user_id, current_date)
    on conflict (user_id) do update
      set full_unlock_before = current_date;
  end if;

  return true;
end;
$$;

-- Only the Edge Function's service-role key calls this — never a client
-- session directly, so no grant to `authenticated`.
grant execute on function public.record_verified_purchase(uuid, text, text, jsonb) to service_role;
