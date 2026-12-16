-- =====================================================================
-- AirTrack GMU — Foto modem saat konfirmasi penarikan tidak wajib lagi
--
-- confirm_pickup sama dengan versi 20261211000000, kecuali:
--  * p_photo_path boleh kosong (default null). Form sales tidak lagi meminta foto.
-- Tidak ada perubahan tabel (device_pickups.photo_path memang boleh null).
-- =====================================================================

begin;

drop function if exists public.confirm_pickup(bigint, text, text, double precision, double precision);
create or replace function public.confirm_pickup(
  p_pickup_id  bigint,
  p_sn         text,
  p_photo_path text default null,
  p_lat        double precision default null,
  p_lng        double precision default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p   public.device_pickups;
  v_dev public.devices;
begin
  select * into v_p from public.device_pickups where id = p_pickup_id for update;
  if not found or v_p.status not in ('perlu_ditarik', 'dijadwalkan') then
    raise exception 'Penarikan tidak ditemukan atau sudah selesai';
  end if;
  if coalesce(v_p.assigned_to, '00000000-0000-0000-0000-000000000000') <> auth.uid() and not public.is_admin() then
    raise exception 'Penarikan ini tidak ditugaskan ke Anda';
  end if;
  select * into v_dev from public.devices where id = v_p.device_id for update;
  if v_dev.serial_number <> public.normalize_sn(p_sn) then
    raise exception 'SN yang discan (%) berbeda dengan SN pelanggan (%)', p_sn, v_dev.serial_number;
  end if;

  update public.device_pickups
     set status = 'ditarik', picked_at = now(), photo_path = nullif(trim(p_photo_path), '')
   where id = v_p.id;
  update public.followups
     set status = 'selesai', notes = coalesce(notes, 'Modem sudah ditarik'), done_at = now()
   where field_sale_id = v_p.field_sale_id and status = 'terjadwal';
  update public.devices set status = 'retur_pelanggan', holder_id = auth.uid() where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'tarik', v_dev.status, 'retur_pelanggan', null, auth.uid(),
                              'Penarikan #' || v_p.id, p_lat, p_lng);
end;
$$;

revoke execute on function public.confirm_pickup(bigint, text, text, double precision, double precision) from public, anon;
grant execute on function public.confirm_pickup(bigint, text, text, double precision, double precision) to authenticated;

notify pgrst, 'reload schema';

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
