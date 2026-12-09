-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 5b: rumus Laporan Performa berbasis hari
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261214000000_tahap5_rekrut_agen.sql.
-- Aman dijalankan ulang (isi target lama hanya diubah sekali, create or replace).
-- Setelah itu generate ulang src/types/database.ts (tidak ada kolom baru,
-- jadi tipe tidak berubah).
--
-- Aturan (disetujui pemilik proyek, mengikuti sheet 01 dan 06 dashboard):
--   * sales_targets.target sekarang = TARGET PER HARI (default 1 kalau tidak
--     diisi, untuk sales aktif). Isi lama (target bulanan) diubah menjadi 1.
--   * Hari dihitung = report_periods.working_days (default Senin–Jumat).
--     Target (hari) = hari dihitung sebulan penuh, untuk sales dengan target > 0.
--     Target area = jumlah target (hari) sales di area itu.
--   * ACT harian = langganan dengan activation_date hari itu, dihitung untuk
--     field_sales.sales_id (penjualan aktif dengan fab_no sama). Langganan tanpa
--     field_sales: dihitung untuk profil dengan sales_agent_code yang sama; kalau
--     kodenya tidak punya akun, masuk baris "Kode tanpa akun" per kode.
--     field_sales tanpa sales_id dan langganan tanpa kode masuk baris "Tanpa sales".
--   * AGEN harian = agent_recruits terverifikasi dengan verified_at (WIB) hari itu.
--   * Hari tercapai = jumlah hari Senin–Jumat dalam periode (sampai hari ini)
--     dengan ACT + AGEN >= target per hari. Maksimal = hari dihitung.
--   * Capaian % = hari tercapai / target (hari); Gap = hari tercapai - target (hari)
--     (negatif = kurang, sama dengan tanda Gap versi sebelumnya);
--     Rata-rata/hari = (ACT + AGEN) / hari dihitung. Dihitung di aplikasi.
--   * Stock tim = modem 'dibawa' milik sales (per sales) / sales di area (per area).
--
-- Isi:
--   1. sales_targets: isi lama -> 1 (sekali), batas 0–100 per hari
--   2. performance_report_data dibuat ulang (signature sama)
--   3. performance_report dan performance_report_shared tetap (hanya memanggil _data)
--   4. Hak akses + query cek
-- =====================================================================

begin;


-- 1. Target per hari ---------------------------------------------------------
-- Penanda "belum dimigrasi": constraint lama masih mengizinkan 10000.
-- Kalau migrasi dijalankan ulang, target per hari yang sudah diisi admin tidak tersentuh.
do $do$
begin
  if exists (
    select 1 from pg_constraint
     where conrelid = 'public.sales_targets'::regclass
       and conname = 'sales_targets_target_check'
       and pg_get_constraintdef(oid) like '%10000%'
  ) then
    update public.sales_targets set target = 1;
    alter table public.sales_targets drop constraint sales_targets_target_check;
  end if;

  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.sales_targets'::regclass
       and conname = 'sales_targets_target_check'
  ) then
    alter table public.sales_targets
      add constraint sales_targets_target_check check (target between 0 and 100);
  end if;
end
$do$;

comment on column public.sales_targets.target is
  'Target per hari (ACT + AGEN). 0 = tidak ditarget. Tidak ada baris = 1 untuk sales aktif.';


-- 2. performance_report_data -------------------------------------------------
-- p_public = true: tanpa id dan kode sales (untuk link publik).
create or replace function public.performance_report_data(p_period date, p_public boolean)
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
  v_from_ts  timestamptz := v_start::timestamp at time zone 'Asia/Jakarta';
  v_to_ts    timestamptz := v_end::timestamp at time zone 'Asia/Jakarta';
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

  -- Hari kerja yang sudah lewat (untuk keterangan progres bulan)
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
           s.activation_date                                       as d,
           s.sales_agent_code                                      as code,
           s.sales_agent_name                                      as report_name,
           fs.id is null                                           as not_input,
           case when fs.id is not null then fs.sales_id else pr.id end as sales_id,
           -- Baris tanpa sales: per kode kalau belum diinput dan kodenya ada,
           -- selain itu satu baris "Tanpa sales"
           case when fs.id is null then s.sales_agent_code end     as orphan_code
      from public.subscriptions s
      left join lateral (
        select f.id, f.sales_id
          from public.field_sales f
         where f.fab_no = s.fab_no and f.sale_status = 'aktif'
         order by f.sold_at desc
         limit 1
      ) fs on true
      left join public.profiles pr
        on fs.id is null and pr.sales_agent_code = s.sales_agent_code
     where s.activation_date >= v_start and s.activation_date < v_end
  ),
  agen as (
    select r.sales_id, (r.verified_at at time zone 'Asia/Jakarta')::date as d
      from public.agent_recruits r
     where r.status = 'terverifikasi'
       and r.verified_at >= v_from_ts and r.verified_at < v_to_ts
  ),
  targets as (
    select sales_id, target from public.sales_targets where period = v_start
  ),
  people as (
    select pr.id as sales_id, pr.full_name as name, pr.sales_agent_code as code, pr.area_id,
           coalesce(t.target, case when pr.role = 'sales' and pr.is_active then 1 else 0 end)::int as per_day
      from public.profiles pr
      left join targets t on t.sales_id = pr.id
     where (pr.role = 'sales' and pr.is_active)
        or t.sales_id is not null
        or exists (select 1 from subs s where s.sales_id = pr.id)
        or exists (select 1 from agen a where a.sales_id = pr.id)
  ),
  daily as (
    select x.sales_id, x.d, count(*)::int as n
      from (
        select sales_id, d from subs where sales_id is not null
        union all
        select sales_id, d from agen
      ) x
     group by x.sales_id, x.d
  ),
  achieved as (
    select p.sales_id, least(v_wd, count(*))::int as days
      from people p
      join daily dl on dl.sales_id = p.sales_id
     where p.per_day > 0
       and dl.n >= p.per_day
       and extract(isodow from dl.d) < 6
       and dl.d <= v_today
     group by p.sales_id
  ),
  stock_sales as (
    select d.holder_id as sales_id, count(*)::int as n
      from public.devices d
     where d.status = 'dibawa' and d.holder_id is not null
     group by d.holder_id
  ),
  sales_rows as (
    select p.sales_id, p.name, p.code, p.area_id, true as has_account,
           p.per_day,
           case when p.per_day > 0 then v_wd else 0 end                              as target_days,
           coalesce((select a.days from achieved a where a.sales_id = p.sales_id), 0) as achieved_days,
           (select count(*) from subs s where s.sales_id = p.sales_id)::int           as act,
           (select count(*) from agen g where g.sales_id = p.sales_id)::int           as agen,
           (select count(*) from subs s where s.sales_id = p.sales_id and s.not_input)::int as not_input,
           coalesce((select st.n from stock_sales st where st.sales_id = p.sales_id), 0) as stock
      from people p
    union all
    select null,
           case when s.orphan_code is null then 'Tanpa sales'
                else coalesce(max(s.report_name), 'Tanpa nama') end,
           s.orphan_code, null, false,
           0, 0, 0,
           count(*)::int, 0,
           (count(*) filter (where s.not_input))::int,
           0
      from subs s
     where s.sales_id is null
     group by s.orphan_code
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
           coalesce(sum(sr.per_day), 0)::int       as per_day,
           coalesce(sum(sr.target_days), 0)::int   as target_days,
           coalesce(sum(sr.achieved_days), 0)::int as achieved_days,
           coalesce(sum(sr.act), 0)::int           as act,
           coalesce(sum(sr.agen), 0)::int          as agen,
           coalesce(sum(sr.not_input), 0)::int     as not_input,
           coalesce((select st.n from stock st where st.area_id is not distinct from al.area_id), 0) as stock
      from area_list al
      left join sales_rows sr on sr.area_id is not distinct from al.area_id
     group by al.area_id, al.name, al.sort_order
  )
  select jsonb_build_object(
    'version',              2,
    'period',               to_char(v_start, 'YYYY-MM-DD'),
    'working_days',         v_wd,
    'working_days_default', v_default,
    'working_days_set',     v_wd_set,
    'elapsed_days',         v_elapsed,
    'areas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'area_id', ar.area_id, 'name', ar.name, 'per_day', ar.per_day,
               'target_days', ar.target_days, 'achieved_days', ar.achieved_days,
               'act', ar.act, 'agen', ar.agen, 'not_input', ar.not_input, 'stock', ar.stock)
             order by ar.sort_order, ar.name)
        from area_rows ar), '[]'::jsonb),
    'sales', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'name', sr.name, 'area_id', sr.area_id, 'area_name', coalesce(al.name, 'Tanpa area'),
                 'has_account', sr.has_account,
                 -- sales = akun sales; kode = kode di laporan tanpa akun; tanpa = tidak ada sales
                 'kind', case when sr.has_account then 'sales' when sr.code is null then 'tanpa' else 'kode' end,
                 'per_day', sr.per_day,
                 'target_days', sr.target_days, 'achieved_days', sr.achieved_days,
                 'act', sr.act, 'agen', sr.agen, 'not_input', sr.not_input, 'stock', sr.stock)
               || case when p_public then '{}'::jsonb
                       else jsonb_build_object('sales_id', sr.sales_id, 'code', sr.code) end
             order by coalesce(al.sort_order, 2147483647), sr.has_account desc, sr.name)
        from sales_rows sr
        left join area_list al on al.area_id = sr.area_id), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;


-- 3. performance_report / performance_report_shared --------------------------
-- Tidak berubah: keduanya hanya memanggil performance_report_data, jadi otomatis
-- memakai rumus baru. Link publik tetap tanpa id dan kode sales (p_public = true).


-- 4. Hak akses fungsi --------------------------------------------------------
-- create or replace mempertahankan hak akses lama; dicabut ulang untuk memastikan.
revoke execute on function public.performance_report_data(date, boolean) from public, anon, authenticated;
grant execute on function public.performance_report(date) to authenticated;
grant execute on function public.performance_report_shared(text) to anon, authenticated;

commit;


-- =====================================================================
-- CEK (jalankan setelah commit)
-- 1. Hasil yang benar: hanya satu baris, performance_report_shared(text).
-- =====================================================================
select p.oid::regprocedure as fungsi_yang_bisa_dieksekusi_anon
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and has_function_privilege('anon', p.oid, 'execute')
 order by 1;

-- 2. Target per hari (opsional): semua isi lama sudah 1, batas 0–100
--   select target, count(*) from public.sales_targets group by 1 order by 1;
--   select pg_get_constraintdef(oid) from pg_constraint where conname = 'sales_targets_target_check';
