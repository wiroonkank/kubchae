-- I wish health · ฐานข้อมูลกลางของระบบครัว (Supabase / PostgreSQL)
-- วิธีใช้: Supabase Dashboard → SQL Editor → New query → วางไฟล์นี้ทั้งไฟล์ → Run
-- รันซ้ำได้ ไม่ลบข้อมูลเดิม

-- 1) รายชื่อพนักงานที่มีสิทธิ์ (allowlist) — เฉพาะอีเมลในตารางนี้อ่าน/แก้ข้อมูลได้
create table if not exists public.staff (
  email text primary key,
  name  text,
  role  text not null default 'staff',   -- owner / chef / admin / staff (เผื่ออนาคต)
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;   -- ไม่มี policy = อ่านผ่าน API ไม่ได้

create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where lower(email) = lower(auth.jwt() ->> 'email'));
$$;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

-- 2) ข้อมูลครัว เก็บเป็นก้อนตามหมวด: ings, recipes, hidden, stock, cheap, exp, plan, set, seen
create table if not exists public.kitchen_data (
  key           text primary key,
  value         jsonb not null,
  updated_at    timestamptz not null default now(),
  updated_by    text
);

-- 3) รูปจริงของเมนู (ย่อแล้ว เก็บเป็น data URL) ผูกกับชื่อเมนู
create table if not exists public.menu_photos (
  name        text primary key,
  data        text not null,
  updated_at  timestamptz not null default now(),
  updated_by  text
);

-- 4) บันทึกว่าใครแก้อะไรเมื่อไร
create table if not exists public.change_log (
  id         bigserial primary key,
  tbl        text not null,
  key        text not null,
  action     text not null,
  at         timestamptz not null default now(),
  by_email   text
);

create or replace function public.touch_and_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if tg_op = 'DELETE' then
    k := coalesce(to_jsonb(old) ->> 'key', to_jsonb(old) ->> 'name');
    insert into public.change_log(tbl, key, action, by_email) values (tg_table_name, k, 'delete', auth.jwt() ->> 'email');
    return old;
  end if;
  new.updated_at := now();
  new.updated_by := auth.jwt() ->> 'email';
  k := coalesce(to_jsonb(new) ->> 'key', to_jsonb(new) ->> 'name');
  insert into public.change_log(tbl, key, action, by_email) values (tg_table_name, k, lower(tg_op), new.updated_by);
  return new;
end $$;
revoke all on function public.touch_and_log() from public, anon, authenticated;   -- ใช้ผ่าน trigger เท่านั้น

drop trigger if exists kitchen_data_touch on public.kitchen_data;
create trigger kitchen_data_touch before insert or update on public.kitchen_data
  for each row execute function public.touch_and_log();
drop trigger if exists kitchen_data_del on public.kitchen_data;
create trigger kitchen_data_del after delete on public.kitchen_data
  for each row execute function public.touch_and_log();
drop trigger if exists menu_photos_touch on public.menu_photos;
create trigger menu_photos_touch before insert or update on public.menu_photos
  for each row execute function public.touch_and_log();
drop trigger if exists menu_photos_del on public.menu_photos;
create trigger menu_photos_del after delete on public.menu_photos
  for each row execute function public.touch_and_log();

-- 5) สิทธิ์: เฉพาะพนักงานใน allowlist
alter table public.kitchen_data enable row level security;
alter table public.menu_photos  enable row level security;
alter table public.change_log   enable row level security;

drop policy if exists "staff all" on public.kitchen_data;
create policy "staff all" on public.kitchen_data for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists "staff all" on public.menu_photos;
create policy "staff all" on public.menu_photos for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists "staff read" on public.change_log;
create policy "staff read" on public.change_log for select to authenticated
  using (public.is_staff());

-- 6) ให้ทุกเครื่องเห็นการแก้ไขทันที (Realtime)
do $$ begin
  begin alter publication supabase_realtime add table public.kitchen_data; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.menu_photos;  exception when duplicate_object then null; end;
end $$;

-- 7) เพิ่มพนักงาน: แก้อีเมลแล้วรันบรรทัดนี้ (เพิ่มกี่คนก็ได้)
--    แล้วสร้างบัญชีอีเมล+รหัสผ่านเดียวกันที่ Authentication → Users → Add user
-- insert into public.staff(email, name, role) values ('owner@example.com', 'เจ้าของร้าน', 'owner') on conflict do nothing;
