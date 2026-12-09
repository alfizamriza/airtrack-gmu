-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 4: snapshot stok bulanan (F-32)
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261211000000_tahap4_keluhan_eskalasi.sql.
-- Aman dijalankan ulang (if not exists, create or replace, drop ... if exists,
-- cron.schedule dengan nama tetap).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. Tabel stock_snapshots: jumlah modem per status di akhir bulan
--   2. take_stock_snapshot(): isi snapshot bulan sebelumnya, hanya pada tanggal 1 (WIB)
--   3. Jadwal pg_cron setiap hari 00:05 WIB; fungsi hanya bekerja pada tanggal 1
--   4. Hak akses + query cek
--
-- Catatan jadwal: tanggal 1 pukul 00:05 WIB = hari terakhir bulan sebelumnya
-- pukul 17:05 UTC. Cron standar tidak bisa menulis "hari terakhir bulan",
-- jadi job jalan setiap hari 17:05 UTC dan fungsi berhenti kalau tanggal WIB bukan 1.
-- Snapshot pertama tersedia pada tanggal 1 bulan depan; bulan yang sudah lewat
-- tidak diisi mundur (angka stok masa lalu tidak bisa dihitung tepat).
-- =====================================================================

begin;


-- 1. Tabel stock_snapshots ---------------------------------------------------
create table if not exists public.stock_snapshots (
  id        bigint generated always as identity primary key,
  period    date not null,                          -- hari pertama bulan, contoh 2026-12-01
  status    public.device_status not null,
  total     int not null default 0 check (total >= 0),
  taken_at  timestamptz not null default now(),
  constraint stock_snapshots_period_first_day check (extract(day from period) = 1),
  constraint stock_snapshots_period_status_key unique (period, status)
);

alter table public.stock_snapshots enable row level security;

-- Admin hanya membaca; isi hanya lewat take_stock_snapshot() (security definer)
drop policy if exists "admin baca" on public.stock_snapshots;
create policy "admin baca" on public.stock_snapshots for select to authenticated
  using (public.is_admin());

revoke all on public.stock_snapshots from anon, public;
revoke insert, update, delete, truncate on public.stock_snapshots from authenticated;
grant select on public.stock_snapshots to authenticated;


-- 2. take_stock_snapshot() -------------------------------------------------
-- Dipanggil pg_cron (tanpa user). Mengisi jumlah per status untuk bulan
-- sebelumnya. Semua nilai device_status ikut ditulis (0 kalau kosong) supaya
-- baris "Stok akhir" di dashboard lengkap. Kembali: jumlah baris baru
-- (0 kalau bukan tanggal 1 WIB atau snapshot bulan itu sudah ada).
create or replace function public.take_stock_snapshot()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today  date := (now() at time zone 'Asia/Jakarta')::date;
  v_period date;
  v_rows   int;
begin
  if auth.uid() is not null then
    raise exception 'Hanya dijalankan oleh jadwal sistem';
  end if;
  if extract(day from v_today) <> 1 then
    return 0;
  end if;
  v_period := (v_today - interval '1 month')::date;

  insert into public.stock_snapshots (period, status, total)
  select v_period, s.status, coalesce(c.total, 0)
    from unnest(enum_range(null::public.device_status)) as s(status)
    left join (
      select d.status, count(*)::int as total
        from public.devices d
       group by d.status
    ) c on c.status = s.status
  on conflict (period, status) do nothing;

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;


-- 3. Jadwal pg_cron (17:05 UTC setiap hari = 00:05 WIB) ----------------------
-- Kalau pg_cron tidak bisa dipasang, jadwal dilewati (NOTICE) tanpa
-- menggagalkan migrasi.
do $do$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      create extension pg_cron;
    exception when others then
      raise notice 'pg_cron tidak bisa diaktifkan (%). Jadwal snapshot stok dilewati.', sqlerrm;
    end;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('airtrack-stock-snapshot', '5 17 * * *', 'select public.take_stock_snapshot()');
  end if;
end
$do$;


-- 4. Hak akses fungsi -----------------------------------------------------
-- Hanya pg_cron (pemilik) yang menjalankan; tidak di-grant ke authenticated.
revoke execute on function public.take_stock_snapshot() from public, anon, authenticated;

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

-- 2. Jadwal pg_cron (opsional): harus ada satu baris airtrack-stock-snapshot, '5 17 * * *'
--   select jobname, schedule, command, active from cron.job where jobname = 'airtrack-stock-snapshot';

-- 3. Hak tabel (opsional): anon tidak punya hak apa pun, authenticated hanya SELECT
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and table_name = 'stock_snapshots' order by 1, 2;
