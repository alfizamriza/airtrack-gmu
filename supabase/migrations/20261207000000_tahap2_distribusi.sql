-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 2: distribusi
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor.
-- Aman dijalankan ulang: setiap bagian memakai if not exists / drop if exists.
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. Kolom device_movements.photo_path (foto saat tandai rusak, F-15)
--   2. Policy: sales tujuan transfer yang masih menunggu boleh membaca modemnya (F-13)
--   3. Fungsi cancel_request: pengaju membatalkan permintaan yang masih menunggu
--   4. mark_damaged dibuat ulang dengan parameter p_photo_path (F-15)
--
-- Tidak termasuk: index device_requests_one_pending sudah ada di schema.sql.
-- =====================================================================

begin;

-- 1. Foto pada riwayat perpindahan --------------------------------------
alter table public.device_movements
  add column if not exists photo_path text;

comment on column public.device_movements.photo_path is
  'Path foto di bucket field-photos (<user_id>/<file>.jpg). Diisi saat tandai rusak.';


-- 2. Sales tujuan transfer boleh membaca modem yang ditransfer kepadanya --
-- Tanpa ini, permintaan transfer masuk tampil tanpa SN karena RLS devices
-- hanya mengizinkan pemegang. Policy device_requests tidak membaca devices,
-- jadi tidak ada rekursi policy.
drop policy if exists "sales lihat modem transfer masuk" on public.devices;
create policy "sales lihat modem transfer masuk" on public.devices for select to authenticated
  using (
    exists (select 1 from public.device_requests r
             where r.device_id = devices.id
               and r.type = 'transfer'
               and r.status = 'menunggu'
               and r.to_user_id = auth.uid())
  );


-- 3. Batalkan permintaan transfer / retur ---------------------------------
drop function if exists public.cancel_request(bigint);
create function public.cancel_request(p_request_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.device_requests;
begin
  if not public.is_active_user() then raise exception 'Akun tidak aktif'; end if;

  select * into v_req from public.device_requests where id = p_request_id for update;
  if not found or v_req.status <> 'menunggu' then
    raise exception 'Permintaan tidak ditemukan atau sudah diproses';
  end if;
  if v_req.from_user_id <> auth.uid() then
    raise exception 'Hanya pengaju yang bisa membatalkan permintaan ini';
  end if;

  update public.device_requests
     set status = 'batal', responded_at = now(), responded_by = auth.uid()
   where id = p_request_id;
end;
$$;

revoke execute on function public.cancel_request(bigint) from public, anon;
grant execute on function public.cancel_request(bigint) to authenticated;


-- 4. Tandai rusak dengan foto ---------------------------------------------
-- Signature berubah, jadi fungsi lama di-drop supaya tidak ada overload.
-- Riwayat ditulis langsung (bukan lewat log_movement) agar photo_path ikut
-- tersimpan tanpa mengubah log_movement yang dipakai banyak fungsi.
drop function if exists public.mark_damaged(text, text);
drop function if exists public.mark_damaged(text, text, text);
create function public.mark_damaged(p_sn text, p_reason text, p_photo_path text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Alasan rusak wajib diisi'; end if;
  if coalesce(trim(p_photo_path), '') = '' then raise exception 'Foto modem rusak wajib diisi'; end if;
  if split_part(p_photo_path, '/', 1) <> auth.uid()::text then
    raise exception 'Path foto tidak valid';
  end if;

  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status not in ('gudang', 'dibawa', 'retur_pelanggan') then
    raise exception 'SN % berstatus %, tidak bisa ditandai rusak', p_sn, v_dev.status;
  end if;

  update public.devices set status = 'rusak', holder_id = null where id = v_dev.id;
  update public.device_requests set status = 'batal', responded_at = now(), responded_by = auth.uid()
   where device_id = v_dev.id and status = 'menunggu';

  insert into public.device_movements
    (device_id, type, from_status, to_status, from_user_id, to_user_id, actor_id, note, photo_path)
  values
    (v_dev.id, 'rusak', v_dev.status, 'rusak', v_dev.holder_id, null, auth.uid(), trim(p_reason), p_photo_path);
end;
$$;

revoke execute on function public.mark_damaged(text, text, text) from public, anon;
grant execute on function public.mark_damaged(text, text, text) to authenticated;

commit;

-- Cek hasil (opsional):
--   select column_name from information_schema.columns
--    where table_name = 'device_movements' and column_name = 'photo_path';
--   select proname, pg_get_function_identity_arguments(oid)
--     from pg_proc where proname in ('mark_damaged', 'cancel_request');
--   select policyname from pg_policies where tablename = 'devices';
