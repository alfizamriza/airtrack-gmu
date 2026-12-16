-- =====================================================================
-- AirTrack GMU — Selesaikan pengecualian "SN asing" dan "Belum diinput sales"
-- sebagai pelanggan lama (sekali jalan)
--
-- Jalankan manual: Supabase Dashboard > SQL Editor > tempel file ini > Run
--
-- Yang dilakukan, untuk setiap pengecualian TERBUKA berjenis sn_asing atau belum_diinput:
--   1. SN asing: modem ditambahkan ke stok di PO pilihan (status gudang, tanpa IMEI),
--      material = material terbanyak di PO itu. Riwayat: "masuk".
--   2. Dibuatkan pelanggan lama dari data laporan (sama seperti opsi impor
--      "Buat pelanggan lama"): nama tersamar, alamat = city, area dari pemetaan city,
--      sales dari kode sales (kosong kalau tidak ada akunnya), paket, sewa/beli dari
--      CPE Status, tanggal = tanggal aktivasi.
--   3. Modem jadi Aktif, pemegang dikosongkan. Permintaan transfer/retur yang
--      menunggu untuk modem itu dibatalkan. Riwayat: "aktif".
--   4. Pengecualian ditutup dengan catatan.
--
-- PO tujuan untuk SN asing: isi v_po_number di bawah. Kosong (null) = PO terakhir
-- (tanggal terima terbaru). Jumlah "diharapkan" PO tidak diubah, jadi PO itu akan
-- menunjukkan selisih + sebanyak modem yang ditambahkan.
--
-- Dilewati (dihitung di ringkasan, pengecualian tetap terbuka):
--   - FAB tidak ada di data langganan
--   - modem sudah punya penjualan aktif (akan tertutup otomatis di impor berikutnya)
--   - modem berstatus retur_pelanggan atau rusak
--
-- Satu transaksi. Kalau ada pemeriksaan gagal, tidak ada yang berubah.
-- =====================================================================

begin;

do $$
declare
  v_po_number text := null;   -- contoh: 'PO-2026-011'. null = PO terakhir

  v_batch     public.stock_batches;
  v_material  bigint;
  i           record;
  r           public.subscriptions;
  v_dev       public.devices;
  v_sn        text;
  v_cpe       text;
  v_cpe_type  public.ownership_type;
  v_sales     uuid;
  v_area      bigint;
  v_plan      bigint;
  v_city      text;
  v_added     int := 0;
  v_legacy    int := 0;
  v_no_sales  int := 0;
  v_no_area   int := 0;
  v_skip_fab  int := 0;
  v_skip_sale int := 0;
  v_skip_stat int := 0;
begin
  -- PO tujuan
  if v_po_number is null then
    select * into v_batch from public.stock_batches order by received_at desc, id desc limit 1;
  else
    select * into v_batch from public.stock_batches where po_number = v_po_number order by id desc limit 1;
  end if;
  if v_batch.id is null then
    raise exception 'PO tujuan tidak ditemukan. Tidak ada yang berubah.';
  end if;

  select material_id into v_material
    from public.devices where batch_id = v_batch.id
   group by material_id order by count(*) desc limit 1;
  if v_material is null then
    raise exception 'PO % belum punya modem, material tidak bisa ditentukan. Isi v_po_number dengan PO lain.',
      v_batch.po_number;
  end if;

  for i in
    select * from public.recon_issues
     where status = 'terbuka' and type in ('sn_asing', 'belum_diinput')
     order by id
  loop
    select * into r from public.subscriptions where fab_no = i.fab_no;
    if r.fab_no is null or coalesce(r.sn_cpe, '') = '' then
      v_skip_fab := v_skip_fab + 1;
      continue;
    end if;
    v_sn := public.normalize_sn(r.sn_cpe);

    -- 1. SN asing: tambahkan ke stok PO tujuan
    select * into v_dev from public.devices where serial_number = v_sn;
    if v_dev.id is null then
      insert into public.devices (serial_number, material_id, batch_id, status)
      values (v_sn, v_material, v_batch.id, 'gudang')
      returning * into v_dev;
      perform public.log_movement(v_dev.id, 'masuk', null, 'gudang', null, null,
        format('Batch PO %s, ditambahkan dari laporan MyRepublic (FAB %s)', v_batch.po_number, r.fab_no));
      v_added := v_added + 1;
    end if;

    if v_dev.status in ('retur_pelanggan', 'rusak') then
      v_skip_stat := v_skip_stat + 1;
      continue;
    end if;
    if exists (select 1 from public.field_sales where device_id = v_dev.id and sale_status = 'aktif') then
      v_skip_sale := v_skip_sale + 1;
      continue;
    end if;

    -- 2. Pelanggan lama
    select cpe_status into v_cpe from public.monthly_billings
     where fab_no = r.fab_no order by period desc limit 1;
    v_cpe_type := case when v_cpe ilike '%rent%' then 'sewa'::public.ownership_type
                       when v_cpe ilike '%buy%'  then 'beli'::public.ownership_type
                  end;
    v_sales := null;
    select id into v_sales from public.profiles
     where r.sales_agent_code is not null and sales_agent_code = r.sales_agent_code;
    v_city := nullif(btrim(r.city), '');
    v_area := null;
    if v_city is not null then
      select area_id into v_area from public.city_area_map where lower(btrim(city_name)) = lower(v_city);
    end if;
    v_plan := null;
    if nullif(btrim(r.plan), '') is not null then
      select id into v_plan from public.plans where lower(name) = lower(btrim(r.plan));
    end if;

    insert into public.field_sales (
      device_id, sales_id, installed_by, plan_id, ownership_type,
      customer_name, address, area_id, fab_no, match_status, sale_status, sold_at, is_legacy
    ) values (
      v_dev.id, v_sales, v_sales, v_plan, coalesce(v_cpe_type, 'sewa'),
      coalesce(nullif(btrim(r.customer_name_masked), ''), 'Pelanggan ' || r.fab_no),
      v_city, v_area, r.fab_no, 'cocok', 'aktif',
      (coalesce(r.activation_date, r.order_date, (now() at time zone 'Asia/Jakarta')::date)::timestamp
         at time zone 'Asia/Jakarta'),
      true
    );

    -- 3. Modem jadi Aktif
    update public.device_requests
       set status = 'batal', responded_at = now(),
           note = coalesce(note || ' · ', '') || 'Dibatalkan: modem tercatat di pelanggan (rekonsiliasi)'
     where device_id = v_dev.id and status = 'menunggu';

    if v_dev.status <> 'aktif' or v_dev.holder_id is not null then
      update public.devices set status = 'aktif', holder_id = null where id = v_dev.id;
      perform public.log_movement(v_dev.id, 'aktif', v_dev.status, 'aktif', v_dev.holder_id, null,
        'Pelanggan lama dari rekonsiliasi, FAB ' || r.fab_no);
    end if;

    -- 4. Tutup pengecualian (semua yang terbuka untuk FAB ini, sn_asing dan belum_diinput)
    update public.recon_issues
       set status = 'selesai',
           resolution_note = 'Dibuat sebagai pelanggan lama dari rekonsiliasi'
                             || case when i.type = 'sn_asing' then ', modem ditambahkan ke PO ' || v_batch.po_number
                                     else '' end,
           resolved_at = now()
     where status = 'terbuka' and type in ('sn_asing', 'belum_diinput') and fab_no = r.fab_no;

    v_legacy := v_legacy + 1;
    if v_sales is null then v_no_sales := v_no_sales + 1; end if;
    if v_area is null then v_no_area := v_no_area + 1; end if;
  end loop;

  raise notice 'PO tujuan: % (id %). Modem ditambahkan ke stok: %. Pelanggan lama dibuat: % (tanpa sales %, tanpa area %). Dilewati: FAB/SN tidak ada di laporan %, sudah punya penjualan %, status retur/rusak %.',
    v_batch.po_number, v_batch.id, v_added, v_legacy, v_no_sales, v_no_area, v_skip_fab, v_skip_sale, v_skip_stat;
end;
$$;

commit;
