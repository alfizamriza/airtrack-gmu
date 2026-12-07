-- =====================================================================
-- AirTrack GMU — Hapus data uji batch PO "PO-UJI"
--
-- JANGAN dijalankan otomatis. Jalankan manual sekali sebelum go-live:
--   Supabase Dashboard > SQL Editor > tempel file ini > Run
--
-- Yang dihapus, berurutan:
--   1. device_movements milik modem di batch PO-UJI
--   2. devices di batch PO-UJI
--   3. stock_batches PO-UJI
--
-- Pengaman:
--   - Semua dalam satu transaksi. Kalau ada pemeriksaan gagal, tidak ada yang terhapus.
--   - Berhenti kalau tidak ada batch PO-UJI, atau ada lebih dari satu.
--   - Berhenti kalau modem uji sudah dipakai di tabel lain (serah terima, penjualan,
--     tiket, penarikan, permintaan transfer/retur). Data itu harus dicek manual dulu.
--
-- Hapus permanen tidak bisa dibatalkan. Cek ringkasan di bagian akhir sebelum COMMIT
-- kalau menjalankan bagian per bagian.
-- =====================================================================

begin;

do $$
declare
  v_batch_ids bigint[];
  v_batch_id  bigint;
  v_devices   int;
  v_moves     int;
  v_used      int;
begin
  select array_agg(id) into v_batch_ids
    from public.stock_batches
   where po_number = 'PO-UJI';

  if v_batch_ids is null then
    raise exception 'Batch PO-UJI tidak ditemukan. Tidak ada yang dihapus.';
  end if;
  if array_length(v_batch_ids, 1) > 1 then
    raise exception 'Ada % batch bernama PO-UJI (id: %). Hapus manual per id. Tidak ada yang dihapus.',
      array_length(v_batch_ids, 1), v_batch_ids;
  end if;
  v_batch_id := v_batch_ids[1];

  -- Modem uji yang sudah dipakai di modul lain tidak boleh ikut terhapus diam-diam
  select
      (select count(*) from public.device_requests r join public.devices d on d.id = r.device_id where d.batch_id = v_batch_id)
    + (select count(*) from public.field_sales     f join public.devices d on d.id = f.device_id where d.batch_id = v_batch_id)
    + (select count(*) from public.tickets         t join public.devices d on d.id = t.device_id where d.batch_id = v_batch_id)
    + (select count(*) from public.device_pickups  p join public.devices d on d.id = p.device_id where d.batch_id = v_batch_id)
    into v_used;
  if v_used > 0 then
    raise exception 'Modem di batch PO-UJI sudah dipakai di % baris data lain (permintaan, penjualan, tiket, atau penarikan). Tidak ada yang dihapus.', v_used;
  end if;

  delete from public.device_movements m
   using public.devices d
   where m.device_id = d.id and d.batch_id = v_batch_id;
  get diagnostics v_moves = row_count;

  delete from public.devices where batch_id = v_batch_id;
  get diagnostics v_devices = row_count;

  delete from public.stock_batches where id = v_batch_id;

  raise notice 'Batch PO-UJI (id %) dihapus: % modem, % riwayat perpindahan.', v_batch_id, v_devices, v_moves;
end;
$$;

commit;

-- Cek hasil: harus 0 baris
select id, po_number from public.stock_batches where po_number = 'PO-UJI';
