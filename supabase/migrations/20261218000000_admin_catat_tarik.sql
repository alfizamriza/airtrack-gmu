-- =====================================================================
-- AirTrack GMU — Admin mencatat modem yang sudah ditarik tanpa lewat sales
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261217000000_tahap5_keluhan_pelanggan.sql.
-- Aman dijalankan ulang. Setelah itu generate ulang src/types/database.ts.
--
-- admin_record_pickup(sn, tanggal tarik, catatan, foto opsional):
--   * Hanya admin. Modem harus berstatus aktif atau terjual (masih di pelanggan).
--   * Penarikan aktif (perlu_ditarik / dijadwalkan) untuk modem itu ditandai
--     ditarik. Kalau belum ada, dibuat baris penarikan berstatus ditarik.
--   * Follow-up terjadwal pelanggan itu ditutup.
--   * Modem menjadi retur_pelanggan (tanpa pemegang) dan tercatat di riwayat
--     (tipe tarik). Langkah berikutnya sama seperti biasa: Cek fisik
--     (layak -> gudang, tidak layak -> rusak; penjualan pelanggan ditutup).
-- =====================================================================

begin;

drop function if exists public.admin_record_pickup(text, date, text, text);
create function public.admin_record_pickup(
  p_sn         text,
  p_picked_on  date,
  p_note       text,
  p_photo_path text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev    public.devices;
  v_fs     public.field_sales;
  v_pickup bigint;
  v_today  date := (now() at time zone 'Asia/Jakarta')::date;
  v_at     timestamptz;
  v_note   text := nullif(btrim(p_note), '');
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if v_note is null or char_length(v_note) < 5 then
    raise exception 'Catatan penarikan minimal 5 karakter';
  end if;
  if p_picked_on is null or p_picked_on > v_today then
    raise exception 'Tanggal tarik tidak boleh di masa depan';
  end if;

  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn) for update;
  if not found then raise exception 'Modem tidak ditemukan'; end if;
  if v_dev.status not in ('aktif', 'terjual') then
    raise exception 'Modem berstatus %, bukan di pelanggan', v_dev.status;
  end if;

  select * into v_fs from public.field_sales where device_id = v_dev.id and sale_status = 'aktif';
  if not found then raise exception 'Modem ini tidak punya pelanggan aktif'; end if;

  -- Tanggal tarik hari ini = jam sekarang; tanggal lampau = tengah hari WIB tanggal itu
  v_at := case when p_picked_on = v_today then now()
               else (p_picked_on::timestamp + interval '12 hours') at time zone 'Asia/Jakarta' end;

  select id into v_pickup from public.device_pickups
   where device_id = v_dev.id and status in ('perlu_ditarik', 'dijadwalkan')
   order by created_at desc limit 1
   for update;

  if v_pickup is not null then
    update public.device_pickups
       set status = 'ditarik', picked_at = v_at, photo_path = coalesce(nullif(btrim(p_photo_path), ''), photo_path),
           note = concat_ws(' · ', nullif(note, ''), 'Dicatat admin: ' || v_note)
     where id = v_pickup;
  else
    insert into public.device_pickups (field_sale_id, device_id, reason, status, picked_at, photo_path, note)
    values (v_fs.id, v_dev.id, 'Ditarik langsung (dicatat admin)', 'ditarik', v_at,
            nullif(btrim(p_photo_path), ''), v_note)
    returning id into v_pickup;
  end if;

  update public.followups
     set status = 'selesai', notes = coalesce(notes, 'Modem sudah ditarik (dicatat admin)'), done_at = now()
   where field_sale_id = v_fs.id and status = 'terjadwal';

  update public.devices set status = 'retur_pelanggan', holder_id = null where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'tarik', v_dev.status, 'retur_pelanggan', v_dev.holder_id, null,
    format('Ditarik %s, dicatat admin (penarikan #%s): %s', to_char(p_picked_on, 'DD/MM/YYYY'), v_pickup, v_note));
end;
$$;

revoke execute on function public.admin_record_pickup(text, date, text, text) from public, anon;
grant execute on function public.admin_record_pickup(text, date, text, text) to authenticated;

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
