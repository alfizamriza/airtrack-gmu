-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 5d: pelanggan melapor keluhan sendiri
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261216000000_tahap5_pelanggan_lama.sql.
-- Aman dijalankan ulang. Setelah itu generate ulang src/types/database.ts.
--
-- Halaman publik /lapor: pelanggan memasukkan SN modem. Server (server action,
-- secret key hanya di server) memeriksa SN milik pelanggan aktif GMU, lalu
-- membuat tiket atas nama pelanggan. Tidak ada fungsi atau tabel baru yang
-- dibuka untuk anon: hak akses anon tetap sama.
--
-- Isi:
--   1. tickets.created_by boleh kosong untuk tiket dari pelanggan
--   2. tickets.reported_by_customer, reporter_name, reporter_phone
--   3. Check: tiket staf wajib punya created_by; tiket pelanggan wajib punya
--      nama dan HP pelapor
-- =====================================================================

begin;

alter table public.tickets alter column created_by drop not null;

alter table public.tickets add column if not exists reported_by_customer boolean not null default false;
alter table public.tickets add column if not exists reporter_name  text;
alter table public.tickets add column if not exists reporter_phone text;

alter table public.tickets drop constraint if exists tickets_reporter_check;
alter table public.tickets add constraint tickets_reporter_check check (
  case when reported_by_customer
    then reporter_name is not null and char_length(btrim(reporter_name)) between 2 and 100
         and reporter_phone is not null and reporter_phone ~ '^08[0-9]{8,12}$'
    else created_by is not null
  end
);

comment on column public.tickets.reported_by_customer is
  'true = dilaporkan pelanggan sendiri lewat /lapor (created_by kosong, kontak di reporter_name/reporter_phone)';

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
