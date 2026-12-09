-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 4b: data eskalasi keluhan + status "Proposed to Dismantle"
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah migrasi
-- 20261210000000_tahap4_followup_penarikan.sql.
-- Aman dijalankan ulang (add column if not exists, drop constraint if exists,
-- create or replace).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   0. SN huruf besar: normalize_sn(), cek bentrok, update data lama, trigger,
--      dan semua fungsi yang mencari SN memakai normalize_sn()
--   1. Kolom baru tickets untuk template eskalasi ke grup MyRepublic:
--      lampu CPE (pilihan ganda + lainnya + foto), speedtest (teks, angka
--      opsional, screenshot), cek Web GUI (teks + screenshot)
--   2. Status layanan berhenti = Suspended, Terminated, atau Proposed to Dismantle
--      (fungsi bantu is_service_stopped)
--   3. daily_checks: Proposed to Dismantle ikut memicu penarikan modem sewa
--   4. v_customer_status: Proposed to Dismantle tampil sebagai suspended
--   5. reconcile_import: sewa/beli dari CPE Status ("Rent" = sewa, "Buy" = beli,
--      selain itu tidak dibandingkan); Proposed to Dismantle ikut reminder bayar
--   6. resolve_recon_issue: aturan sewa/beli yang sama; CPE Status yang tidak
--      mengandung Rent/Buy ditolak
--   7. Hak akses fungsi + query cek anon
--
-- Kalau bagian 0 berhenti dengan "SN bentrok", ada dua SN yang hanya beda huruf
-- besar/kecil atau spasi. Seluruh migrasi batal; rapikan dulu datanya, lalu jalankan ulang.
-- =====================================================================

begin;

-- 0. SN huruf besar ----------------------------------------------------------
-- Sama dengan normalizeSn() di aplikasi: buang semua spasi, huruf besar.
create or replace function public.normalize_sn(p_sn text)
returns text
language sql
immutable
set search_path = public
as $$
  select upper(regexp_replace(p_sn, '\s', '', 'g'));
$$;

-- Hentikan migrasi kalau normalisasi membuat SN dobel
do $do$
declare
  v_list text;
begin
  select string_agg(k, ', ') into v_list
    from (select public.normalize_sn(serial_number) as k
            from public.devices
           group by 1
          having count(*) > 1) d;
  if v_list is not null then
    raise exception 'SN bentrok setelah dijadikan huruf besar: %', v_list;
  end if;
end
$do$;

-- Update satu kali untuk data lama
update public.devices      set serial_number = public.normalize_sn(serial_number)
 where serial_number is distinct from public.normalize_sn(serial_number);
update public.subscriptions set sn_cpe = public.normalize_sn(sn_cpe)
 where sn_cpe is distinct from public.normalize_sn(sn_cpe);
update public.recon_issues set sn = public.normalize_sn(sn)
 where sn is distinct from public.normalize_sn(sn);

-- Trigger: data baru selalu tersimpan huruf besar, dari jalur mana pun
create or replace function public.normalize_device_sn()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.serial_number := public.normalize_sn(new.serial_number);
  return new;
end;
$$;

create or replace function public.normalize_subscription_sn()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.sn_cpe := public.normalize_sn(new.sn_cpe);
  return new;
end;
$$;

create or replace function public.normalize_recon_sn()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.sn := public.normalize_sn(new.sn);
  return new;
end;
$$;

drop trigger if exists devices_normalize_sn on public.devices;
create trigger devices_normalize_sn
  before insert or update of serial_number on public.devices
  for each row execute function public.normalize_device_sn();

drop trigger if exists subscriptions_normalize_sn on public.subscriptions;
create trigger subscriptions_normalize_sn
  before insert or update of sn_cpe on public.subscriptions
  for each row execute function public.normalize_subscription_sn();

drop trigger if exists recon_issues_normalize_sn on public.recon_issues;
create trigger recon_issues_normalize_sn
  before insert or update of sn on public.recon_issues
  for each row execute function public.normalize_recon_sn();

-- Fungsi yang mencari SN: definisi terbaru masing-masing, hanya trim(SN) diganti
-- normalize_sn(SN). Parameter, isi lain, dan hak akses tetap.

-- receive_device: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.receive_device(
  p_batch_id    bigint,
  p_sn          text,
  p_imei        text,
  p_material_id bigint
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if not exists (select 1 from public.stock_batches where id = p_batch_id and status = 'terbuka') then
    raise exception 'Batch PO tidak ditemukan atau sudah ditutup';
  end if;
  if p_imei is not null and not public.imei_valid(p_imei) then
    raise exception 'IMEI % tidak valid (harus 15 digit dan lolos cek Luhn)', p_imei;
  end if;
  if exists (select 1 from public.devices where serial_number = public.normalize_sn(p_sn)) then
    raise exception 'SN % sudah terdaftar', public.normalize_sn(p_sn);
  end if;
  if p_imei is not null and exists (select 1 from public.devices where imei = p_imei) then
    raise exception 'IMEI % sudah terdaftar', p_imei;
  end if;

  insert into public.devices (serial_number, imei, material_id, batch_id, status)
  values (public.normalize_sn(p_sn), p_imei, p_material_id, p_batch_id, 'gudang')
  returning id into v_id;

  perform public.log_movement(v_id, 'masuk', null, 'gudang', null, null, 'Batch PO ' || p_batch_id);
  return v_id;
end;
$$;


-- handover_devices: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.handover_devices(p_sales_id uuid, p_sns text[])
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sn  text;
  v_dev public.devices;
  v_n   int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if not exists (select 1 from public.profiles where id = p_sales_id and role = 'sales' and is_active) then
    raise exception 'Sales tujuan tidak ditemukan atau tidak aktif';
  end if;

  foreach v_sn in array p_sns loop
    select * into v_dev from public.devices where serial_number = public.normalize_sn(v_sn) for update;
    if not found then raise exception 'SN % tidak ditemukan', v_sn; end if;
    if v_dev.status <> 'gudang' then
      raise exception 'SN % berstatus %, bukan gudang', v_sn, v_dev.status;
    end if;
    update public.devices set status = 'dibawa', holder_id = p_sales_id where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'keluar', 'gudang', 'dibawa', null, p_sales_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;


-- request_transfer: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.request_transfer(p_sn text, p_to_user uuid, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
  v_id  bigint;
begin
  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn);
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' then raise exception 'Hanya modem berstatus dibawa yang bisa ditransfer'; end if;
  if v_dev.holder_id <> auth.uid() and not public.is_admin() then
    raise exception 'Modem ini tidak sedang Anda pegang';
  end if;
  if p_to_user = v_dev.holder_id then raise exception 'Sales tujuan sama dengan pemegang sekarang'; end if;
  if not exists (select 1 from public.profiles where id = p_to_user and role = 'sales' and is_active) then
    raise exception 'Sales tujuan tidak ditemukan atau tidak aktif';
  end if;

  insert into public.device_requests (type, device_id, from_user_id, to_user_id, note)
  values ('transfer', v_dev.id, v_dev.holder_id, p_to_user, p_note)
  returning id into v_id;
  return v_id;
end;
$$;


-- request_return: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.request_return(p_sn text, p_note text default null)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
  v_id  bigint;
begin
  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn);
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' or v_dev.holder_id <> auth.uid() then
    raise exception 'Modem ini tidak sedang Anda pegang';
  end if;
  insert into public.device_requests (type, device_id, from_user_id, note)
  values ('retur', v_dev.id, auth.uid(), p_note)
  returning id into v_id;
  return v_id;
end;
$$;


-- receive_return: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.receive_return(p_sn text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' then raise exception 'SN % berstatus %, bukan dibawa', p_sn, v_dev.status; end if;

  update public.devices set status = 'gudang', holder_id = null where id = v_dev.id;
  update public.device_requests
     set status = 'diterima', responded_at = now(), responded_by = auth.uid()
   where device_id = v_dev.id and status = 'menunggu';
  perform public.log_movement(v_dev.id, 'retur', 'dibawa', 'gudang', v_dev.holder_id, null, p_note);
end;
$$;


-- mark_damaged: sama dengan versi di 20261207000000_tahap2_distribusi.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.mark_damaged(p_sn text, p_reason text, p_photo_path text)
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

  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn) for update;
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


-- sell_device: sama dengan versi di 20261209000000_tahap3_laporan_performa.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.sell_device(
  p_sn                text,
  p_plan_id           bigint,
  p_ownership         public.ownership_type,
  p_customer_name     text,
  p_customer_phone    text,
  p_nik_last4         text,
  p_address           text,
  p_village           text,
  p_area_id           bigint,
  p_lat               double precision,
  p_lng               double precision,
  p_gps_accuracy      real,
  p_location_manual   boolean,
  p_photo_house_path  text,
  p_photo_device_path text,
  p_sale_channel      public.sale_channel default 'act',
  p_agent_name        text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev     public.devices;
  v_id      bigint;
  v_max_m   int := public.setting_int('gps_max_accuracy_m', 50);
  v_channel public.sale_channel := coalesce(p_sale_channel, 'act');
  v_agent   text := case when coalesce(p_sale_channel, 'act') = 'agen' then nullif(trim(p_agent_name), '') end;
begin
  if not public.is_active_user() then raise exception 'Akun tidak aktif'; end if;

  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' or v_dev.holder_id <> auth.uid() then
    raise exception 'SN % tidak bisa dijual: status %, bukan modem yang Anda pegang', p_sn, v_dev.status;
  end if;
  if not coalesce(p_location_manual, false) and (p_gps_accuracy is null or p_gps_accuracy > v_max_m) then
    raise exception 'Akurasi GPS % m melebihi batas % m, ambil ulang lokasi', p_gps_accuracy, v_max_m;
  end if;
  if coalesce(p_photo_house_path, '') = '' or coalesce(p_photo_device_path, '') = '' then
    raise exception 'Foto rumah dan foto modem wajib diisi';
  end if;
  if char_length(v_agent) > 100 then
    raise exception 'Nama agen maksimal 100 karakter';
  end if;

  insert into public.field_sales (
    device_id, sales_id, installed_by, plan_id, ownership_type,
    customer_name, customer_phone, nik_last4, address, village, area_id,
    lat, lng, gps_accuracy_m, location_manual, photo_house_path, photo_device_path,
    sale_channel, agent_name
  ) values (
    v_dev.id, auth.uid(), auth.uid(), p_plan_id, p_ownership,
    p_customer_name, p_customer_phone, p_nik_last4, p_address, p_village, p_area_id,
    p_lat, p_lng, p_gps_accuracy, coalesce(p_location_manual, false), p_photo_house_path, p_photo_device_path,
    v_channel, v_agent
  ) returning id into v_id;

  update public.devices set status = 'terjual' where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'terjual', 'dibawa', 'terjual', auth.uid(), null, null, p_lat, p_lng);

  -- F-36: jadwal follow-up otomatis
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at) values
    (v_id, auth.uid(), auth.uid(), 'cek_instalasi', current_date + 1),
    (v_id, auth.uid(), auth.uid(), 'sapa',          current_date + 7);

  return v_id;
end;
$$;


-- confirm_pickup: sama dengan versi di 20261210000000_tahap4_followup_penarikan.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.confirm_pickup(
  p_pickup_id  bigint,
  p_sn         text,
  p_photo_path text,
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
  if coalesce(trim(p_photo_path), '') = '' then
    raise exception 'Foto modem yang ditarik wajib diisi';
  end if;
  select * into v_dev from public.devices where id = v_p.device_id for update;
  if v_dev.serial_number <> public.normalize_sn(p_sn) then
    raise exception 'SN yang discan (%) berbeda dengan SN pelanggan (%)', p_sn, v_dev.serial_number;
  end if;

  update public.device_pickups
     set status = 'ditarik', picked_at = now(), photo_path = p_photo_path
   where id = v_p.id;
  update public.followups
     set status = 'selesai', notes = coalesce(notes, 'Modem sudah ditarik'), done_at = now()
   where field_sale_id = v_p.field_sale_id and status = 'terjadwal';
  update public.devices set status = 'retur_pelanggan', holder_id = auth.uid() where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'tarik', v_dev.status, 'retur_pelanggan', null, auth.uid(),
                              'Penarikan #' || v_p.id, p_lat, p_lng);
end;
$$;


-- inspect_returned_device: sama dengan versi di schema.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.inspect_returned_device(p_sn text, p_is_ok boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into v_dev from public.devices where serial_number = public.normalize_sn(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'retur_pelanggan' then
    raise exception 'SN % berstatus %, bukan retur_pelanggan', p_sn, v_dev.status;
  end if;

  update public.followups
     set status = 'selesai', notes = coalesce(notes, 'Modem sudah ditarik'), done_at = now()
   where status = 'terjadwal'
     and field_sale_id in (select id from public.field_sales where device_id = v_dev.id and sale_status = 'aktif');
  update public.field_sales set sale_status = 'dibatalkan', cancel_reason = coalesce(p_note, 'Modem ditarik')
   where device_id = v_dev.id and sale_status = 'aktif';

  if p_is_ok then
    update public.devices set status = 'gudang', holder_id = null where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'cek_layak', 'retur_pelanggan', 'gudang', v_dev.holder_id, null, p_note);
  else
    update public.devices set status = 'rusak', holder_id = null where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'rusak', 'retur_pelanggan', 'rusak', v_dev.holder_id, null, p_note);
  end if;
end;
$$;


-- swap_device: sama dengan versi di 20261210000000_tahap4_followup_penarikan.sql, hanya trim(SN) -> normalize_sn(SN)
create or replace function public.swap_device(
  p_field_sale_id     bigint,
  p_new_sn            text,
  p_photo_device_path text,
  p_note              text,
  p_ticket_id         bigint default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fs   public.field_sales;
  v_old  public.devices;
  v_new  public.devices;
  v_t    public.tickets;
  v_note text := nullif(trim(p_note), '');
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if v_note is null then raise exception 'Alasan tukar unit wajib diisi'; end if;
  if coalesce(trim(p_photo_device_path), '') = '' then raise exception 'Foto modem baru wajib diisi'; end if;

  select * into v_fs from public.field_sales where id = p_field_sale_id for update;
  if not found or v_fs.sale_status <> 'aktif' then
    raise exception 'Penjualan tidak ditemukan atau sudah dibatalkan';
  end if;

  select * into v_old from public.devices where id = v_fs.device_id for update;
  if v_old.status not in ('terjual', 'aktif') then
    raise exception 'Modem lama berstatus %, tidak bisa ditukar', v_old.status;
  end if;

  select * into v_new from public.devices where serial_number = public.normalize_sn(p_new_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_new_sn; end if;
  if v_new.id = v_old.id then raise exception 'SN baru sama dengan SN lama'; end if;
  if not (v_new.status = 'gudang' or (v_new.status = 'dibawa' and v_new.holder_id = v_fs.sales_id)) then
    raise exception 'SN % berstatus %, harus dari gudang atau stok sales pemilik pelanggan', p_new_sn, v_new.status;
  end if;

  if p_ticket_id is not null then
    select * into v_t from public.tickets where id = p_ticket_id for update;
    if not found or v_t.field_sale_id <> v_fs.id then
      raise exception 'Tiket tidak cocok dengan pelanggan ini';
    end if;
  end if;

  -- Modem lama ditarik
  update public.devices set status = 'retur_pelanggan', holder_id = null where id = v_old.id;
  perform public.log_movement(v_old.id, 'tarik', v_old.status, 'retur_pelanggan', v_old.holder_id, null,
                              format('Tukar unit, diganti SN %s: %s', v_new.serial_number, v_note));

  -- Modem baru terjual ke pelanggan yang sama
  update public.devices set status = 'terjual', holder_id = v_fs.sales_id where id = v_new.id;
  perform public.log_movement(v_new.id, 'terjual', v_new.status, 'terjual', v_new.holder_id, v_fs.sales_id,
                              format('Tukar unit, menggantikan SN %s untuk %s', v_old.serial_number, v_fs.customer_name));

  update public.field_sales
     set device_id = v_new.id, photo_device_path = p_photo_device_path, match_status = 'menunggu'
   where id = v_fs.id;

  if p_ticket_id is not null and v_t.status <> 'menunggu_konfirmasi' then
    update public.tickets
       set status = 'menunggu_konfirmasi', device_id = v_new.id,
           admin_note = concat_ws(' · ', nullif(admin_note, ''),
                                  format('Tukar unit %s -> %s', v_old.serial_number, v_new.serial_number))
     where id = p_ticket_id;
  end if;
end;
$$;



-- 1. Data eskalasi keluhan -------------------------------------------------
-- Diisi sales saat membuat tiket (policy insert yang ada tetap berlaku).
-- Screenshot speedtest wajib untuk jenis "lambat" dicek di aplikasi, bukan
-- constraint, supaya tiket lama dan tiket buatan admin (tanpa foto) tetap bisa diubah statusnya.
alter table public.tickets add column if not exists cpe_lights             text[] not null default '{}';
alter table public.tickets add column if not exists cpe_light_other        text;
alter table public.tickets add column if not exists cpe_light_photo_path   text;
alter table public.tickets add column if not exists speedtest_note         text;
alter table public.tickets add column if not exists speedtest_download_mbps numeric(7, 2);
alter table public.tickets add column if not exists speedtest_upload_mbps  numeric(7, 2);
alter table public.tickets add column if not exists speedtest_ping_ms      integer;
alter table public.tickets add column if not exists speedtest_photo_path   text;
alter table public.tickets add column if not exists webgui_note            text;
alter table public.tickets add column if not exists webgui_photo_path      text;

alter table public.tickets drop constraint if exists tickets_cpe_lights_check;
alter table public.tickets add constraint tickets_cpe_lights_check
  check (cpe_lights <@ array['merah', 'hijau', 'biru', 'kuning', 'mati', 'berkedip']::text[]);

alter table public.tickets drop constraint if exists tickets_eskalasi_len_check;
alter table public.tickets add constraint tickets_eskalasi_len_check
  check (coalesce(length(cpe_light_other), 0) <= 100
     and coalesce(length(speedtest_note), 0) <= 500
     and coalesce(length(webgui_note), 0) <= 500);

alter table public.tickets drop constraint if exists tickets_speedtest_range_check;
alter table public.tickets add constraint tickets_speedtest_range_check
  check ((speedtest_download_mbps is null or speedtest_download_mbps between 0 and 10000)
     and (speedtest_upload_mbps is null or speedtest_upload_mbps between 0 and 10000)
     and (speedtest_ping_ms is null or speedtest_ping_ms between 0 and 100000));

comment on column public.tickets.cpe_lights is
  'Indikator lampu CPE, pilihan ganda: merah, hijau, biru, kuning, mati, berkedip';


-- 2. Status layanan berhenti ----------------------------------------------
-- Suspended / Terminated / Proposed to Dismantle (kolom service_status laporan)
create or replace function public.is_service_stopped(p_status text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_status ilike 'suspend%'
               or p_status ilike 'terminat%'
               or p_status ilike '%dismantle%', false);
$$;


-- 3. Cek harian -------------------------------------------------------------
-- Sama dengan versi 20261210000000, hanya kondisi status memakai is_service_stopped().
create or replace function public.daily_checks()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stale_days  int := public.setting_int('unmatched_alert_days', 7);
  v_pickup_days int := public.setting_int('pickup_after_days', 30);
  v_today       date := (now() at time zone 'Asia/Jakarta')::date;
  r record;
  v_pickup_id bigint;
begin
  -- Boleh dipanggil oleh pg_cron (tanpa user) atau admin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Hanya admin';
  end if;

  -- 1. Penjualan lama yang belum cocok
  for r in
    select fs.id, d.serial_number
      from public.field_sales fs
      join public.devices d on d.id = fs.device_id
     where fs.sale_status = 'aktif' and fs.match_status = 'menunggu'
       and fs.sold_at < now() - make_interval(days => v_stale_days)
  loop
    perform public.add_recon_issue('belum_di_laporan', null, r.id, r.serial_number,
      format('Terjual lebih dari %s hari tapi belum muncul di laporan MyRepublic', v_stale_days));
  end loop;

  -- 2. Modem sewa tidak diperpanjang
  for r in
    select distinct on (fs.id) fs.id as field_sale_id, fs.device_id, fs.sales_id, b.period, b.service_status,
           b.invoice_status
      from public.field_sales fs
      join public.monthly_billings b on b.fab_no = fs.fab_no
      join public.devices d on d.id = fs.device_id and d.status = 'aktif'
     where fs.sale_status = 'aktif'
       and fs.ownership_type = 'sewa'
     order by fs.id, b.period desc
  loop
    continue when not (
      public.is_service_stopped(r.service_status)
      and coalesce(upper(r.invoice_status), '') <> 'PAID'
      and r.period + make_interval(days => v_pickup_days) < v_today
    );
    -- Tahan kalau masih ada tiket keluhan terbuka
    continue when exists (select 1 from public.tickets t
                           where t.field_sale_id = r.field_sale_id and t.status <> 'selesai');
    -- Lewati kalau sudah ada penarikan aktif
    continue when exists (select 1 from public.device_pickups p
                           where p.device_id = r.device_id and p.status in ('perlu_ditarik', 'dijadwalkan'));
    -- Masa tunggu setelah pelanggan mau perpanjang
    continue when exists (select 1 from public.device_pickups p
                           where p.device_id = r.device_id and p.status = 'batal' and p.hold_until >= v_today);
    -- Penarikan terakhir gagal: tunggu keputusan admin
    continue when (select p.status from public.device_pickups p
                    where p.device_id = r.device_id
                    order by p.created_at desc, p.id desc limit 1) = 'gagal';

    insert into public.device_pickups (field_sale_id, device_id, reason)
    values (r.field_sale_id, r.device_id,
            format('Sewa tidak diperpanjang: %s sejak periode %s', r.service_status, to_char(r.period, 'MM/YYYY')))
    returning id into v_pickup_id;

    insert into public.followups (field_sale_id, pickup_id, assigned_to, type, due_at)
    values (r.field_sale_id, v_pickup_id, r.sales_id, 'tawar_perpanjangan', v_today);
  end loop;
end;
$$;


-- 4. Status pelanggan --------------------------------------------------------
-- Kolom sama persis dengan versi sebelumnya, jadi cukup create or replace.
create or replace view public.v_customer_status
with (security_invoker = true) as
select fs.id            as field_sale_id,
       fs.sales_id,
       fs.area_id,
       fs.device_id,
       fs.customer_name,
       fs.ownership_type,
       fs.match_status,
       fs.sale_channel,
       fs.sold_at,
       fs.lat,
       fs.lng,
       fs.fab_no,
       d.serial_number,
       d.status         as device_status,
       b.period         as billing_period,
       b.service_status,
       b.invoice_status,
       b.cpe_status,
       case
         when fs.match_status <> 'cocok' then 'menunggu'
         when public.is_service_stopped(b.service_status) then 'suspended'
         else 'aktif'
       end              as map_status,
       (select count(*) from public.tickets t
         where t.field_sale_id = fs.id and t.status <> 'selesai')::int as open_tickets
  from public.field_sales fs
  join public.devices d on d.id = fs.device_id
  left join lateral (
    select mb.period, mb.service_status, mb.invoice_status, mb.cpe_status
      from public.monthly_billings mb
     where mb.fab_no = fs.fab_no
     order by mb.period desc
     limit 1
  ) b on true
 where fs.sale_status = 'aktif';

revoke all on public.v_customer_status from anon, public;
grant select on public.v_customer_status to authenticated;


-- 5. Rekonsiliasi impor ------------------------------------------------------
-- Sama dengan versi schema.sql, kecuali:
--  * jenis_beda hanya dicek kalau CPE Status mengandung "Rent" (sewa) atau "Buy" (beli),
--    contoh "Buy CPE - Cicil 7 Bulan" = beli
--  * reminder bayar (F-37) juga untuk Terminated / Proposed to Dismantle
create or replace function public.reconcile_import(p_import_batch_id bigint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r          record;
  v_dev      public.devices;
  v_fs       public.field_sales;
  v_code     text;
  v_cpe      text;
  v_cpe_type public.ownership_type;
  v_matched  int := 0;
  v_total    int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;

  for r in select * from public.subscriptions where import_batch_id = p_import_batch_id loop
    v_total := v_total + 1;

    if coalesce(r.sn_cpe, '') = '' then
      continue;
    end if;

    select * into v_dev from public.devices where serial_number = public.normalize_sn(r.sn_cpe);
    if not found then
      perform public.add_recon_issue('sn_asing', r.fab_no, null, r.sn_cpe,
                                     'SN di laporan tidak ada di data stok');
      continue;
    end if;

    select * into v_fs from public.field_sales where device_id = v_dev.id and sale_status = 'aktif';
    if not found then
      perform public.add_recon_issue('belum_diinput', r.fab_no, null, r.sn_cpe,
                                     'SN ada di laporan tapi belum diinput penjualannya oleh sales');
      continue;
    end if;

    select sales_agent_code into v_code from public.profiles where id = v_fs.sales_id;

    if v_code is distinct from r.sales_agent_code then
      update public.field_sales set fab_no = r.fab_no, match_status = 'beda' where id = v_fs.id;
      perform public.add_recon_issue('sales_beda', r.fab_no, v_fs.id, r.sn_cpe,
        format('Kode sales laporan %s, pemegang modem %s', r.sales_agent_code, coalesce(v_code, '-')));
    else
      update public.field_sales set fab_no = r.fab_no, match_status = 'cocok' where id = v_fs.id;
      if v_dev.status = 'terjual' then
        update public.devices set status = 'aktif' where id = v_dev.id;
        perform public.log_movement(v_dev.id, 'aktif', 'terjual', 'aktif', null, null,
                                    'Cocok dengan FAB ' || r.fab_no);
      end if;
      v_matched := v_matched + 1;
    end if;

    -- Cek jenis sewa/beli dengan CPE Status terbaru
    select cpe_status into v_cpe from public.monthly_billings
     where fab_no = r.fab_no order by period desc limit 1;
    v_cpe_type := case when v_cpe ilike '%rent%' then 'sewa'::public.ownership_type
                       when v_cpe ilike '%buy%'  then 'beli'::public.ownership_type
                  end;
    if v_cpe_type is not null and v_cpe_type <> v_fs.ownership_type then
      perform public.add_recon_issue('jenis_beda', r.fab_no, v_fs.id, r.sn_cpe,
        format('Input sales %s, CPE Status laporan %s', v_fs.ownership_type, v_cpe));
    end if;
  end loop;

  -- F-37: pelanggan dengan layanan berhenti / belum PAID masuk daftar follow-up
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at)
  select fs.id, fs.sales_id, auth.uid(), 'reminder_bayar', current_date
    from public.monthly_billings b
    join public.field_sales fs on fs.fab_no = b.fab_no and fs.sale_status = 'aktif'
   where b.import_batch_id = p_import_batch_id
     and (public.is_service_stopped(b.service_status) or coalesce(upper(b.invoice_status), '') <> 'PAID')
     and not exists (
       select 1 from public.followups f
        where f.field_sale_id = fs.id and f.type = 'reminder_bayar' and f.status = 'terjadwal');

  update public.import_batches
     set rows_total = v_total, rows_matched = v_matched
   where id = p_import_batch_id;

  return v_matched;
end;
$$;


-- 6. Selesaikan pengecualian rekonsiliasi ----------------------------------
-- Sama dengan versi 20261208000000, kecuali jenis_beda: "Rent" = sewa,
-- "Buy" = beli, selain itu ditolak.
create or replace function public.resolve_recon_issue(p_issue_id bigint, p_note text, p_apply boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_issue public.recon_issues;
  v_fs    public.field_sales;
  v_dev   public.devices;
  v_cpe   text;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'Catatan penyelesaian wajib diisi'; end if;

  select * into v_issue from public.recon_issues where id = p_issue_id for update;
  if not found or v_issue.status <> 'terbuka' then
    raise exception 'Pengecualian tidak ditemukan atau sudah diselesaikan';
  end if;

  if coalesce(p_apply, false) then
    if v_issue.type not in ('sales_beda', 'jenis_beda') then
      raise exception 'Jenis pengecualian ini hanya bisa diselesaikan dengan catatan';
    end if;

    select * into v_fs from public.field_sales where id = v_issue.field_sale_id for update;
    if not found or v_fs.sale_status <> 'aktif' then
      raise exception 'Penjualan terkait tidak aktif, perbaikan tidak bisa diterapkan';
    end if;

    if v_issue.type = 'sales_beda' then
      update public.field_sales
         set match_status = 'cocok', fab_no = coalesce(v_issue.fab_no, fab_no)
       where id = v_fs.id;

      select * into v_dev from public.devices where id = v_fs.device_id for update;
      if v_dev.status = 'terjual' then
        update public.devices set status = 'aktif' where id = v_dev.id;
        perform public.log_movement(v_dev.id, 'aktif', 'terjual', 'aktif', null, null,
                                    'Dicocokkan admin: ' || trim(p_note));
      end if;
    else
      select cpe_status into v_cpe from public.monthly_billings
       where fab_no = coalesce(v_issue.fab_no, v_fs.fab_no)
       order by period desc limit 1;
      if v_cpe is null then raise exception 'CPE Status di laporan tidak ditemukan'; end if;
      if v_cpe not ilike '%rent%' and v_cpe not ilike '%buy%' then
        raise exception 'CPE Status "%" tidak mengandung Rent atau Buy', v_cpe;
      end if;

      update public.field_sales
         set ownership_type = case when v_cpe ilike '%rent%' then 'sewa'::public.ownership_type
                                   else 'beli'::public.ownership_type end
       where id = v_fs.id;
    end if;
  end if;

  update public.recon_issues
     set status = 'selesai', resolution_note = trim(p_note), resolved_by = auth.uid(), resolved_at = now()
   where id = p_issue_id;
end;
$$;


-- 7. Hak akses fungsi -------------------------------------------------------
-- Cabut anon/public dari semua fungsi di public, lalu grant authenticated eksplisit.
revoke execute on all functions in schema public from public, anon;

-- Dipakai di view v_customer_status (security_invoker), trigger, dan fungsi lain
grant execute on function public.is_service_stopped(text) to authenticated;
grant execute on function public.normalize_sn(text) to authenticated;
grant execute on function public.daily_checks() to authenticated;
grant execute on function public.reconcile_import(bigint) to authenticated;
grant execute on function public.resolve_recon_issue(bigint, text, boolean) to authenticated;

-- Satu-satunya fungsi untuk tamu (ikut tercabut oleh revoke di atas, jadi diberi lagi)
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

-- 2. Kolom eskalasi (opsional): harus 10 baris
--   select column_name, data_type from information_schema.columns
--    where table_schema = 'public' and table_name = 'tickets'
--      and column_name in ('cpe_lights', 'cpe_light_other', 'cpe_light_photo_path', 'speedtest_note',
--                          'speedtest_download_mbps', 'speedtest_upload_mbps', 'speedtest_ping_ms',
--                          'speedtest_photo_path', 'webgui_note', 'webgui_photo_path');
