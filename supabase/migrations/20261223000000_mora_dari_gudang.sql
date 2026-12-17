-- =====================================================================
-- AirTrack GMU — Modem dari pelanggan selalu dikembalikan ke Mora
--
-- Keputusan pemilik proyek (17/12/2026): modem yang ditarik dari pelanggan tidak
-- masuk gudang GMU lagi, tetapi dikembalikan ke kantor Mora. Cek fisik dihapus dari
-- aplikasi.
--
-- return_to_mora sama dengan versi 20261222000000, kecuali:
--  * Modem berstatus gudang juga diterima kalau riwayat terakhirnya 'cek_layak'
--    (modem pelanggan yang terlanjur masuk gudang lewat cek fisik alur lama).
--    Modem gudang lain (stok baru, retur dari sales) tetap ditolak.
-- Tidak ada perubahan tabel.
-- =====================================================================

begin;

create or replace function public.return_to_mora(
  p_sns          text[],
  p_returned_on  date,
  p_receiver     text,
  p_note         text default null,
  p_photo_path   text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today    date := (now() at time zone 'Asia/Jakarta')::date;
  v_receiver text := btrim(coalesce(p_receiver, ''));
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_id       bigint;
  v_sn       text;
  v_dev      public.devices;
  v_n        int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if char_length(v_receiver) < 2 then raise exception 'Nama penerima di Mora wajib diisi'; end if;
  if p_returned_on is null then raise exception 'Tanggal pengembalian wajib diisi'; end if;
  if p_returned_on > v_today then raise exception 'Tanggal pengembalian tidak boleh di masa depan'; end if;
  if coalesce(array_length(p_sns, 1), 0) = 0 then raise exception 'Scan minimal satu SN'; end if;
  if array_length(p_sns, 1) > 500 then raise exception 'Maksimal 500 SN sekali serah terima'; end if;

  insert into public.mora_returns (returned_on, receiver_name, note, photo_path, created_by)
  values (p_returned_on, v_receiver, v_note, nullif(btrim(coalesce(p_photo_path, '')), ''), auth.uid())
  returning id into v_id;

  foreach v_sn in array p_sns loop
    select * into v_dev from public.devices where serial_number = public.normalize_sn(v_sn) for update;
    if not found then raise exception 'SN % tidak ditemukan', v_sn; end if;
    -- Gudang hanya kalau masuk gudang lewat cek fisik (modem dari pelanggan, alur lama)
    if not (v_dev.status in ('retur_pelanggan', 'rusak')
            or (v_dev.status = 'gudang'
                and (select m.type from public.device_movements m
                      where m.device_id = v_dev.id
                      order by m.created_at desc, m.id desc limit 1) = 'cek_layak')) then
      raise exception 'SN % berstatus %, bukan Retur pelanggan atau Rusak', v_dev.serial_number, v_dev.status;
    end if;

    -- Pelanggan modem ini selesai: follow-up terjadwal ditutup, penjualan dibatalkan
    update public.followups
       set status = 'selesai', notes = coalesce(notes, 'Modem dikembalikan ke Mora'), done_at = now()
     where status = 'terjadwal'
       and field_sale_id in (select id from public.field_sales where device_id = v_dev.id and sale_status = 'aktif');
    update public.field_sales
       set sale_status = 'dibatalkan', cancel_reason = coalesce(cancel_reason, 'Modem dikembalikan ke Mora')
     where device_id = v_dev.id and sale_status = 'aktif';

    update public.device_pickups
       set status = 'batal',
           note = concat_ws(' · ', nullif(note, ''), 'Dibatalkan: modem dikembalikan ke Mora')
     where device_id = v_dev.id and status in ('perlu_ditarik', 'dijadwalkan');
    update public.device_requests
       set status = 'batal', responded_at = now(), responded_by = auth.uid()
     where device_id = v_dev.id and status = 'menunggu';

    insert into public.mora_return_items (return_id, device_id, from_status)
    values (v_id, v_dev.id, v_dev.status);

    update public.devices set status = 'dikembalikan_mora', holder_id = null where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'kembali_mora', v_dev.status, 'dikembalikan_mora', v_dev.holder_id, null,
      format('Dikembalikan ke Mora %s, diterima %s (serah terima #%s)%s',
             to_char(p_returned_on, 'DD/MM/YYYY'), v_receiver, v_id,
             case when v_note is null then '' else ': ' || v_note end));
    v_n := v_n + 1;
  end loop;

  update public.mora_returns set device_count = v_n where id = v_id;
  return v_id;
end;
$$;

revoke execute on function public.return_to_mora(text[], date, text, text, text) from public, anon;
grant execute on function public.return_to_mora(text[], date, text, text, text) to authenticated;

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

-- 2. Modem pelanggan yang terlanjur masuk gudang lewat cek fisik (bisa dikembalikan ke Mora)
select d.serial_number, d.updated_at
  from public.devices d
 where d.status = 'gudang'
   and (select m.type from public.device_movements m
         where m.device_id = d.id order by m.created_at desc, m.id desc limit 1) = 'cek_layak'
 order by d.updated_at desc;
