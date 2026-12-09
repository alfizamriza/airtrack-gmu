-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 5a: rekrut agen/mitra
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261213000000_tahap4_warehouse_area.sql.
-- Aman dijalankan ulang (if not exists, create or replace, drop ... if exists).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Latar: AGEN di Laporan Performa = jumlah agen/mitra BARU yang sudah
-- terverifikasi, direkrut oleh sales (05 PANDUAN langkah 5). Bukan modem yang
-- dijual lewat agen. Kolom field_sales.sale_channel dibiarkan (default 'act').
--
-- Isi:
--   1. Enum agent_recruit_status: calon, terverifikasi, ditolak
--   2. Tabel agent_recruits
--   3. Trigger: tanggal rekrut dan tanggal verifikasi diisi server, hanya admin
--      yang bisa mengubah status
--   4. RLS: sales hanya miliknya, admin semua
--   5. Hak akses + query cek
-- =====================================================================

begin;


-- 1. Enum status -------------------------------------------------------------
do $do$
begin
  create type public.agent_recruit_status as enum ('calon', 'terverifikasi', 'ditolak');
exception when duplicate_object then null;
end
$do$;


-- 2. Tabel agent_recruits ----------------------------------------------------
create table if not exists public.agent_recruits (
  id            bigint generated always as identity primary key,
  sales_id      uuid not null references public.profiles (id) on delete restrict,
  agent_name    text not null check (char_length(trim(agent_name)) between 3 and 100),
  agent_phone   text not null check (agent_phone ~ '^08[0-9]{8,12}$'),  -- sudah dinormalisasi aplikasi
  area_id       bigint references public.areas (id),
  note          text check (note is null or char_length(note) <= 300),
  status        public.agent_recruit_status not null default 'calon',
  recruited_at  timestamptz not null default now(),
  verified_at   timestamptz,                -- waktu admin memutuskan (terverifikasi atau ditolak)
  verified_by   uuid references public.profiles (id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- Calon belum diputuskan; terverifikasi/ditolak selalu punya waktu keputusan
  constraint agent_recruits_verified_at_check check ((status = 'calon') = (verified_at is null))
);

-- Satu nomor HP hanya boleh tercatat sekali selama belum ditolak,
-- supaya satu agen tidak dihitung dua kali di laporan
create unique index if not exists agent_recruits_phone_active
  on public.agent_recruits (agent_phone) where status <> 'ditolak';
create index if not exists agent_recruits_sales_idx on public.agent_recruits (sales_id, recruited_at desc);
create index if not exists agent_recruits_status_idx on public.agent_recruits (status, recruited_at desc);
create index if not exists agent_recruits_verified_idx on public.agent_recruits (verified_at) where status = 'terverifikasi';

drop trigger if exists agent_recruits_updated_at on public.agent_recruits;
create trigger agent_recruits_updated_at
  before update on public.agent_recruits
  for each row execute function public.set_updated_at();


-- 3. Trigger penjaga ---------------------------------------------------------
-- - Sales tidak bisa memundurkan tanggal rekrut: recruited_at diisi now() untuk
--   non-admin, dan tidak bisa diubah setelah tersimpan.
-- - Hanya admin yang mengubah status. verified_at/verified_by diisi server saat
--   status berubah, dan dikosongkan kalau dikembalikan ke calon.
create or replace function public.guard_agent_recruit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin boolean := public.is_admin();
begin
  if tg_op = 'INSERT' then
    if not v_admin then
      new.recruited_at := now();
      new.status := 'calon';
    end if;
    if new.status = 'calon' then
      new.verified_at := null;
      new.verified_by := null;
    else
      new.verified_at := coalesce(new.verified_at, now());
      new.verified_by := coalesce(new.verified_by, auth.uid());
    end if;
    return new;
  end if;

  -- UPDATE
  new.recruited_at := old.recruited_at;
  new.sales_id := case when v_admin then new.sales_id else old.sales_id end;

  if new.status is distinct from old.status then
    if not v_admin then
      raise exception 'Hanya admin yang bisa mengubah status agen';
    end if;
    if new.status = 'calon' then
      new.verified_at := null;
      new.verified_by := null;
    else
      new.verified_at := now();
      new.verified_by := auth.uid();
    end if;
  else
    new.verified_at := old.verified_at;
    new.verified_by := old.verified_by;
  end if;
  return new;
end;
$$;

drop trigger if exists agent_recruits_guard on public.agent_recruits;
create trigger agent_recruits_guard
  before insert or update on public.agent_recruits
  for each row execute function public.guard_agent_recruit();


-- 4. RLS ---------------------------------------------------------------------
alter table public.agent_recruits enable row level security;

drop policy if exists "baca milik sendiri atau admin" on public.agent_recruits;
create policy "baca milik sendiri atau admin" on public.agent_recruits for select to authenticated
  using (sales_id = auth.uid() or public.is_admin());

drop policy if exists "sales catat calon agen" on public.agent_recruits;
create policy "sales catat calon agen" on public.agent_recruits for insert to authenticated
  with check (public.is_active_user() and sales_id = auth.uid() and status = 'calon');

drop policy if exists "admin tambah" on public.agent_recruits;
create policy "admin tambah" on public.agent_recruits for insert to authenticated
  with check (public.is_admin());

drop policy if exists "sales ubah calon miliknya" on public.agent_recruits;
create policy "sales ubah calon miliknya" on public.agent_recruits for update to authenticated
  using (public.is_active_user() and sales_id = auth.uid() and status = 'calon')
  with check (sales_id = auth.uid() and status = 'calon');

drop policy if exists "admin ubah" on public.agent_recruits;
create policy "admin ubah" on public.agent_recruits for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "sales hapus calon miliknya" on public.agent_recruits;
create policy "sales hapus calon miliknya" on public.agent_recruits for delete to authenticated
  using (public.is_active_user() and sales_id = auth.uid() and status = 'calon');

revoke all on public.agent_recruits from anon, public;
grant select, insert, update, delete on public.agent_recruits to authenticated;


-- 5. Hak akses fungsi --------------------------------------------------------
-- Fungsi trigger tidak dipanggil langsung oleh siapa pun.
revoke execute on function public.guard_agent_recruit() from public, anon, authenticated;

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

-- 2. Hak tabel (opsional): anon tidak punya hak apa pun
--   select grantee, privilege_type from information_schema.role_table_grants
--    where table_schema = 'public' and table_name = 'agent_recruits' order by 1, 2;
