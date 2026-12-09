-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 3b: laporan performa tim
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor.
-- Aman dijalankan ulang (if not exists, drop ... if exists, on conflict).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. Hak akses fungsi: default privileges + revoke anon/public eksplisit
--   2. Kanal penjualan: enum sale_channel, field_sales.sale_channel + agent_name
--   3. Area: seragamkan nama, kolom sort_order, area baru
--   4. Tabel report_periods, sales_targets, report_share_links (+ RLS)
--   5. sell_device dibuat ulang dengan p_sale_channel dan p_agent_name
--   6. Fungsi laporan: performance_report_data (internal),
--      performance_report (admin), performance_report_shared (publik, token)
--   7. Grant akhir + query cek
-- =====================================================================

begin;

-- 1. Fungsi baru di schema public tidak otomatis bisa dieksekusi anon ---
-- Catatan: default privilege per-schema hanya MENAMBAH ke default global.
-- Default global PostgreSQL (EXECUTE ke PUBLIC) tidak ikut tercabut oleh
-- baris "from public" di bawah. Karena itu setiap fungsi baru tetap wajib
-- di-revoke eksplisit (bagian 7), dan query cek di akhir yang memastikan.
alter default privileges in schema public revoke execute on functions from public, anon;


-- 2. Kanal penjualan (ACT = langsung oleh sales, AGEN = lewat agen/mitra) --
do $$
begin
  create type public.sale_channel as enum ('act', 'agen');
exception when duplicate_object then null;
end $$;

alter table public.field_sales
  add column if not exists sale_channel public.sale_channel not null default 'act',
  add column if not exists agent_name text;

do $$
begin
  alter table public.field_sales
    add constraint field_sales_agent_name_len check (agent_name is null or char_length(agent_name) <= 100);
exception when duplicate_object then null;
end $$;


-- 3. Area: nama tanpa awalan, urutan tampil mengikuti laporan grup -------
alter table public.areas add column if not exists sort_order integer not null default 1000;

update public.areas set name = 'Banda Aceh'
 where name = 'Kota Banda Aceh'
   and not exists (select 1 from public.areas where name = 'Banda Aceh');
update public.areas set name = 'Bireuen'
 where name = 'Kabupaten Bireuen'
   and not exists (select 1 from public.areas where name = 'Bireuen');

insert into public.areas (name) values
  ('Lhokseumawe'),
  ('Langsa'),
  ('Aceh Tamiang (Timur)'),
  ('Aceh Utara'),
  ('Pidie Jaya'),
  ('Pidie'),
  ('Abdya'),
  ('Subulussalam'),
  ('Aceh Singkil'),
  ('Aceh Barat')
on conflict (name) do nothing;

update public.areas a set sort_order = v.ord
  from (values
    ('Banda Aceh', 10), ('Bireuen', 20), ('Lhokseumawe', 30), ('Langsa', 40),
    ('Aceh Tamiang (Timur)', 50), ('Aceh Utara', 60), ('Pidie Jaya', 70), ('Pidie', 80),
    ('Abdya', 90), ('Subulussalam', 100), ('Aceh Singkil', 110), ('Aceh Barat', 120)
  ) as v(name, ord)
 where a.name = v.name;


-- 4. Tabel laporan ------------------------------------------------------

-- Hari kerja per bulan (kosong = Senin–Jumat dihitung otomatis)
create table if not exists public.report_periods (
  period        date primary key check (extract(day from period) = 1),
  working_days  integer not null check (working_days between 1 and 31),
  updated_by    uuid references public.profiles (id) default auth.uid(),
  updated_at    timestamptz not null default now()
);

-- Target per sales per bulan. Target area = jumlah target sales di area itu.
create table if not exists public.sales_targets (
  period      date not null check (extract(day from period) = 1),
  sales_id    uuid not null references public.profiles (id),
  target      integer not null check (target between 0 and 10000),
  updated_by  uuid references public.profiles (id) default auth.uid(),
  updated_at  timestamptz not null default now(),
  primary key (period, sales_id)
);

-- Link baca publik /r/<token>. Token 64 karakter hex dari dua UUID acak.
-- Berlaku sampai akhir bulan berikutnya (WIB) setelah link dibuat.
create table if not exists public.report_share_links (
  token       text primary key
              default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '')
              check (token ~ '^[0-9a-f]{64}$'),
  period      date not null check (extract(day from period) = 1),
  created_by  uuid not null references public.profiles (id) default auth.uid(),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
              default ((date_trunc('month', now() at time zone 'Asia/Jakarta') + interval '2 months') at time zone 'Asia/Jakarta'),
  revoked_at  timestamptz
);
create index if not exists report_share_links_period_idx on public.report_share_links (period, created_at desc);

drop trigger if exists report_periods_updated_at on public.report_periods;
create trigger report_periods_updated_at before update on public.report_periods
  for each row execute function public.set_updated_at();
drop trigger if exists sales_targets_updated_at on public.sales_targets;
create trigger sales_targets_updated_at before update on public.sales_targets
  for each row execute function public.set_updated_at();

alter table public.report_periods     enable row level security;
alter table public.sales_targets      enable row level security;
alter table public.report_share_links enable row level security;

drop policy if exists "admin kelola" on public.report_periods;
drop policy if exists "baca hari kerja" on public.report_periods;
create policy "admin kelola" on public.report_periods for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "baca hari kerja" on public.report_periods for select to authenticated using (true);

drop policy if exists "admin kelola" on public.sales_targets;
drop policy if exists "sales lihat targetnya" on public.sales_targets;
create policy "admin kelola" on public.sales_targets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat targetnya" on public.sales_targets for select to authenticated
  using (sales_id = auth.uid());

drop policy if exists "admin kelola" on public.report_share_links;
create policy "admin kelola" on public.report_share_links for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Supabase memberi tabel baru ke anon lewat default privileges: cabut eksplisit
revoke all on public.report_periods, public.sales_targets, public.report_share_links from anon, public;
grant select, insert, update, delete on public.report_periods, public.sales_targets, public.report_share_links to authenticated;


-- 5. sell_device dengan kanal penjualan ---------------------------------
drop function if exists public.sell_device(
  text, bigint, public.ownership_type, text, text, text, text, text, bigint,
  double precision, double precision, real, boolean, text, text
);
drop function if exists public.sell_device(
  text, bigint, public.ownership_type, text, text, text, text, text, bigint,
  double precision, double precision, real, boolean, text, text, public.sale_channel, text
);
create function public.sell_device(
  p_sn                text,
  p_plan_id           bigint,
  p_ownership         public.ownership_type,
  p_customer_name     text,
  p_customer_phone    text,
  p_nik_last4         text,
  p_address           text,
  p_village           text,
  p_area_id           bigint,
  p_lat               double precision,
  p_lng               double precision,
  p_gps_accuracy      real,
  p_location_manual   boolean,
  p_photo_house_path  text,
  p_photo_device_path text,
  p_sale_channel      public.sale_channel default 'act',
  p_agent_name        text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev     public.devices;
  v_id      bigint;
  v_max_m   int := public.setting_int('gps_max_accuracy_m', 50);
  v_channel public.sale_channel := coalesce(p_sale_channel, 'act');
  v_agent   text := case when coalesce(p_sale_channel, 'act') = 'agen' then nullif(trim(p_agent_name), '') end;
begin
  if not public.is_active_user() then raise exception 'Akun tidak aktif'; end if;

  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' or v_dev.holder_id <> auth.uid() then
    raise exception 'SN % tidak bisa dijual: status %, bukan modem yang Anda pegang', p_sn, v_dev.status;
  end if;
  if not coalesce(p_location_manual, false) and (p_gps_accuracy is null or p_gps_accuracy > v_max_m) then
    raise exception 'Akurasi GPS % m melebihi batas % m, ambil ulang lokasi', p_gps_accuracy, v_max_m;
  end if;
  if coalesce(p_photo_house_path, '') = '' or coalesce(p_photo_device_path, '') = '' then
    raise exception 'Foto rumah dan foto modem wajib diisi';
  end if;
  if char_length(v_agent) > 100 then
    raise exception 'Nama agen maksimal 100 karakter';
  end if;

  insert into public.field_sales (
    device_id, sales_id, installed_by, plan_id, ownership_type,
    customer_name, customer_phone, nik_last4, address, village, area_id,
    lat, lng, gps_accuracy_m, location_manual, photo_house_path, photo_device_path,
    sale_channel, agent_name
  ) values (
    v_dev.id, auth.uid(), auth.uid(), p_plan_id, p_ownership,
    p_customer_name, p_customer_phone, p_nik_last4, p_address, p_village, p_area_id,
    p_lat, p_lng, p_gps_accuracy, coalesce(p_location_manual, false), p_photo_house_path, p_photo_device_path,
    v_channel, v_agent
  ) returning id into v_id;

  update public.devices set status = 'terjual' where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'terjual', 'dibawa', 'terjual', auth.uid(), null, null, p_lat, p_lng);

  -- F-36: jadwal follow-up otomatis
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at) values
    (v_id, auth.uid(), auth.uid(), 'cek_instalasi', current_date + 1),
    (v_id, auth.uid(), auth.uid(), 'sapa',          current_date + 7);

  return v_id;
end;
$$;


-- 6. Laporan performa ---------------------------------------------------
-- Aturan:
--  * Pencapaian = subscriptions dengan activation_date di bulan p_period.
--  * Pemilik = profiles dengan sales_agent_code sama. Tanpa akun = baris
--    "Kode tanpa akun" (kode + nama dari laporan) di area "Tanpa area".
--  * Area = profiles.area_id (kosong = "Tanpa area").
--  * ACT/AGEN dari field_sales aktif dengan fab_no sama. Tidak ada = ACT,
--    dan dihitung sebagai "belum diinput sales".
--  * Hari kerja = report_periods.working_days, default Senin–Jumat.
--    Hari lewat = Senin–Jumat tanggal 1 s/d hari ini (WIB), maks hari kerja.
--    Periode lampau = semua hari kerja; periode mendatang = 0.
--  * Stock = modem 'dibawa' milik sales di area itu (posisi saat ini).
-- p_public = true: tanpa id dan kode sales (untuk link publik).
drop function if exists public.performance_report_data(date, boolean);
create function public.performance_report_data(p_period date, p_public boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_start    date := date_trunc('month', p_period)::date;
  v_end      date := (date_trunc('month', p_period) + interval '1 month')::date;
  v_today    date := (now() at time zone 'Asia/Jakarta')::date;
  v_default  int;
  v_wd       int;
  v_wd_set   boolean;
  v_elapsed  int;
  v_result   jsonb;
begin
  select count(*)::int into v_default
    from generate_series(v_start, v_end - 1, interval '1 day') d
   where extract(isodow from d) < 6;

  select working_days into v_wd from public.report_periods where period = v_start;
  v_wd_set := v_wd is not null;
  v_wd := coalesce(v_wd, v_default);

  if v_today >= v_end then
    v_elapsed := v_wd;
  elsif v_today < v_start then
    v_elapsed := 0;
  else
    select least(v_wd, count(*)::int) into v_elapsed
      from generate_series(v_start, v_today, interval '1 day') d
     where extract(isodow from d) < 6;
  end if;

  with subs as (
    select s.fab_no,
           s.sales_agent_code       as code,
           s.sales_agent_name       as report_name,
           pr.id                    as sales_id,
           coalesce(fs.sale_channel, 'act'::public.sale_channel) as channel,
           fs.id is null            as not_input
      from public.subscriptions s
      left join public.profiles pr on pr.sales_agent_code = s.sales_agent_code
      left join lateral (
        select f.id, f.sale_channel
          from public.field_sales f
         where f.fab_no = s.fab_no and f.sale_status = 'aktif'
         order by f.sold_at desc
         limit 1
      ) fs on true
     where s.activation_date >= v_start and s.activation_date < v_end
  ),
  targets as (
    select sales_id, target from public.sales_targets where period = v_start
  ),
  people as (
    select pr.id as sales_id, pr.full_name as name, pr.sales_agent_code as code, pr.area_id
      from public.profiles pr
     where (pr.role = 'sales' and pr.is_active)
        or exists (select 1 from targets t where t.sales_id = pr.id)
        or exists (select 1 from subs s where s.sales_id = pr.id)
  ),
  sales_rows as (
    select p.sales_id, p.name, p.code, p.area_id, true as has_account,
           coalesce(t.target, 0)::int                                        as target,
           (count(s.fab_no) filter (where s.channel = 'act'))::int           as act,
           (count(s.fab_no) filter (where s.channel = 'agen'))::int          as agen,
           (count(s.fab_no) filter (where s.not_input))::int                 as not_input
      from people p
      left join targets t on t.sales_id = p.sales_id
      left join subs s on s.sales_id = p.sales_id
     group by p.sales_id, p.name, p.code, p.area_id, t.target
    union all
    select null, coalesce(max(s.report_name), case when s.code is null then 'Tanpa kode sales' else 'Tanpa nama' end),
           s.code, null, false, 0,
           (count(*) filter (where s.channel = 'act'))::int,
           (count(*) filter (where s.channel = 'agen'))::int,
           (count(*) filter (where s.not_input))::int
      from subs s
     where s.sales_id is null
     group by s.code
  ),
  stock as (
    select pr.area_id, count(*)::int as n
      from public.devices d
      join public.profiles pr on pr.id = d.holder_id
     where d.status = 'dibawa'
     group by pr.area_id
  ),
  area_list as (
    select a.id as area_id, a.name, a.sort_order from public.areas a
    union all
    select null, 'Tanpa area', 2147483647
     where exists (select 1 from sales_rows where area_id is null)
        or exists (select 1 from stock where area_id is null)
  ),
  area_rows as (
    select al.area_id, al.name, al.sort_order,
           coalesce(sum(sr.target), 0)::int    as target,
           coalesce(sum(sr.act), 0)::int       as act,
           coalesce(sum(sr.agen), 0)::int      as agen,
           coalesce(sum(sr.not_input), 0)::int as not_input,
           coalesce((select st.n from stock st where st.area_id is not distinct from al.area_id), 0) as stock
      from area_list al
      left join sales_rows sr on sr.area_id is not distinct from al.area_id
     group by al.area_id, al.name, al.sort_order
  )
  select jsonb_build_object(
    'period',               to_char(v_start, 'YYYY-MM-DD'),
    'working_days',         v_wd,
    'working_days_default', v_default,
    'working_days_set',     v_wd_set,
    'elapsed_days',         v_elapsed,
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'area_id', ar.area_id, 'name', ar.name, 'target', ar.target, 'act', ar.act,
               'agen', ar.agen, 'not_input', ar.not_input, 'stock', ar.stock)
             order by ar.sort_order, ar.name)
        from area_rows ar), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'name', sr.name, 'area_id', sr.area_id, 'area_name', coalesce(al.name, 'Tanpa area'),
                 'has_account', sr.has_account, 'target', sr.target, 'act', sr.act, 'agen', sr.agen,
                 'not_input', sr.not_input)
               || case when p_public then '{}'::jsonb
                       else jsonb_build_object('sales_id', sr.sales_id, 'code', sr.code) end
             order by coalesce(al.sort_order, 2147483647), sr.has_account desc, sr.name)
        from sales_rows sr
        left join area_list al on al.area_id = sr.area_id), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- Admin: laporan lengkap (dengan id dan kode sales)
drop function if exists public.performance_report(date);
create function public.performance_report(p_period date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  return public.performance_report_data(p_period, false);
end;
$$;

-- Publik lewat token: hanya rekap angka dan nama sales.
-- Token salah / dicabut / kedaluwarsa = null (tanpa membedakan sebabnya).
drop function if exists public.performance_report_shared(text);
create function public.performance_report_shared(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_link public.report_share_links;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select * into v_link from public.report_share_links
   where token = p_token and revoked_at is null and expires_at > now();
  if not found then return null; end if;
  return public.performance_report_data(v_link.period, true)
         || jsonb_build_object('expires_at', v_link.expires_at);
end;
$$;


-- 7. Hak akses fungsi ---------------------------------------------------
-- Cabut anon/public dari SEMUA fungsi di public (termasuk Tahap 2 dan 3).
-- authenticated tetap punya grant eksplisit dari schema.sql dan di bawah;
-- log_movement / add_recon_issue tetap tertutup untuk authenticated.
revoke execute on all functions in schema public from public, anon;

-- Tahap 2
grant execute on function public.cancel_request(bigint) to authenticated;
grant execute on function public.mark_damaged(text, text, text) to authenticated;
-- Tahap 3
grant execute on function public.resolve_recon_issue(bigint, text, boolean) to authenticated;
-- Migrasi ini
grant execute on function public.sell_device(
  text, bigint, public.ownership_type, text, text, text, text, text, bigint,
  double precision, double precision, real, boolean, text, text, public.sale_channel, text
) to authenticated;
grant execute on function public.performance_report(date) to authenticated;
-- Fungsi internal: hanya dipanggil dari performance_report / _shared
revoke execute on function public.performance_report_data(date, boolean) from authenticated;

-- Satu-satunya fungsi untuk tamu
grant execute on function public.performance_report_shared(text) to anon, authenticated;

commit;


-- =====================================================================
-- CEK (jalankan setelah commit). Hasil yang benar: hanya satu baris,
-- performance_report_shared(text).
-- =====================================================================
select p.oid::regprocedure as fungsi_yang_bisa_dieksekusi_anon
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and has_function_privilege('anon', p.oid, 'execute')
 order by 1;
