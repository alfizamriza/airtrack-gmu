-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 4: follow-up, keluhan, penarikan, peta
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor.
-- pg_cron diaktifkan otomatis di bagian 10 kalau belum aktif.
-- Aman dijalankan ulang (if not exists, create or replace, drop ... if exists,
-- on conflict, cron.schedule dengan nama tetap).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. Kolom baru: device_pickups.hold_until, followups.contacted_at
--   2. Setelan: template WA, ticket_overdue_days, renewal_hold_days
--   3. Policy petugas penarikan (baca pelanggan + modem selama tugas aktif)
--   4. record_followup: tolak yang sudah selesai, hasil "mau perpanjang"
--   5. mark_followup_contact: catat kontak saat tombol WA/telepon ditekan
--   6. confirm_pickup: foto wajib; fail_pickup: petugas tandai gagal
--   7. swap_device: tukar unit di baris field_sales yang sama
--   8. daily_checks: tanggal WIB, masa tunggu perpanjangan, lewati gagal
--   9. View v_customer_status (peta dan laporan per sales)
--  10. Jadwal pg_cron 00:00 WIB
--  11. Hak akses fungsi + query cek
-- =====================================================================

begin;

-- 1. Kolom baru -----------------------------------------------------------
-- hold_until: penarikan dibatalkan karena pelanggan mau perpanjang.
-- Sampai tanggal ini daily_checks tidak membuat penarikan baru untuk modem itu.
alter table public.device_pickups add column if not exists hold_until date;
-- contacted_at: terakhir kali tombol WA/telepon ditekan untuk tugas ini (F-38)
alter table public.followups add column if not exists contacted_at timestamptz;


-- 2. Setelan --------------------------------------------------------------
insert into public.app_settings (key, value, description) values
  ('ticket_overdue_days', '3',  'Hari sebelum tiket keluhan terbuka ditandai merah'),
  ('renewal_hold_days',   '14', 'Hari tunggu setelah pelanggan mau perpanjang sebelum boleh masuk daftar ditarik lagi'),
  ('wa_template_sapa',
   'Assalamualaikum Bapak/Ibu {nama}, saya {sales} dari MyRepublic Air (GMU). Bagaimana koneksi WiFi-nya selama seminggu ini? Kalau ada kendala, silakan kabari saya ya. Terima kasih.',
   'Template WhatsApp sapa pelanggan. Variabel: {nama}, {paket}, {sales}'),
  ('wa_template_bayar',
   'Assalamualaikum Bapak/Ibu {nama}, saya {sales} dari MyRepublic Air. Kami ingin mengingatkan tagihan paket {paket} bulan ini belum terbayar. Kalau sudah membayar, mohon abaikan pesan ini. Terima kasih.',
   'Template WhatsApp pengingat bayar. Variabel: {nama}, {paket}, {sales}'),
  ('wa_template_konfirmasi',
   'Assalamualaikum Bapak/Ibu {nama}, saya {sales} dari MyRepublic Air. Kendala WiFi yang Bapak/Ibu laporkan sudah kami tangani. Apakah sekarang sudah bisa digunakan dengan normal?',
   'Template WhatsApp konfirmasi perbaikan WiFi. Variabel: {nama}, {paket}, {sales}'),
  ('wa_template_perpanjangan',
   'Assalamualaikum Bapak/Ibu {nama}, saya {sales} dari MyRepublic Air. Layanan paket {paket} Bapak/Ibu saat ini terhenti karena belum diperpanjang. Apakah ingin melanjutkan? Saya bisa bantu prosesnya.',
   'Template WhatsApp tawar perpanjangan sewa. Variabel: {nama}, {paket}, {sales}')
on conflict (key) do nothing;


-- 3. Petugas penarikan ----------------------------------------------------
-- Fungsi bantu security definer: menghindari rekursi policy
-- (policy device_pickups membaca field_sales, policy baru field_sales membaca device_pickups).
-- Akses hanya selama penarikan berstatus perlu_ditarik / dijadwalkan dan ditugaskan ke user ini.
create or replace function public.is_active_pickup_assignee_for_sale(p_field_sale_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.device_pickups p
     where p.field_sale_id = p_field_sale_id
       and p.assigned_to = auth.uid()
       and p.status in ('perlu_ditarik', 'dijadwalkan'));
$$;

create or replace function public.is_active_pickup_assignee_for_device(p_device_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.device_pickups p
     where p.device_id = p_device_id
       and p.assigned_to = auth.uid()
       and p.status in ('perlu_ditarik', 'dijadwalkan'));
$$;

drop policy if exists "petugas lihat pelanggan penarikan" on public.field_sales;
create policy "petugas lihat pelanggan penarikan" on public.field_sales for select to authenticated
  using (public.is_active_pickup_assignee_for_sale(id));

drop policy if exists "petugas lihat modem penarikan" on public.devices;
create policy "petugas lihat modem penarikan" on public.devices for select to authenticated
  using (public.is_active_pickup_assignee_for_device(id));


-- 4. record_followup ------------------------------------------------------
-- p_will_renew = true pada follow-up tawar perpanjangan: penarikan dibatalkan
-- dan ditahan renewal_hold_days hari (hold_until).
drop function if exists public.record_followup(bigint, public.followup_result, public.followup_channel, text, smallint, date);
drop function if exists public.record_followup(bigint, public.followup_result, public.followup_channel, text, smallint, date, boolean);
create function public.record_followup(
  p_followup_id  bigint,
  p_result       public.followup_result,
  p_channel      public.followup_channel,
  p_notes        text default null,
  p_rating       smallint default null,
  p_next_date    date default null,
  p_will_renew   boolean default false
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_f     public.followups;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_hold  int := public.setting_int('renewal_hold_days', 14);
begin
  select * into v_f from public.followups where id = p_followup_id for update;
  if not found then raise exception 'Follow-up tidak ditemukan'; end if;
  if v_f.assigned_to <> auth.uid() and not public.is_admin() then
    raise exception 'Follow-up ini bukan tugas Anda';
  end if;
  if v_f.status <> 'terjadwal' then
    raise exception 'Follow-up ini sudah dicatat';
  end if;
  if p_next_date is not null and p_next_date < v_today then
    raise exception 'Tanggal follow-up berikutnya tidak boleh sebelum hari ini';
  end if;
  if coalesce(p_will_renew, false) and v_f.type <> 'tawar_perpanjangan' then
    raise exception 'Pilihan mau perpanjang hanya untuk follow-up tawar perpanjangan';
  end if;

  update public.followups
     set result = p_result, channel = p_channel, notes = nullif(trim(p_notes), ''), rating = p_rating,
         next_followup_at = p_next_date, status = 'selesai', done_at = now()
   where id = v_f.id;

  -- Hasil konfirmasi perbaikan mengubah status tiket
  if v_f.ticket_id is not null then
    if p_result = 'sudah_bisa' then
      update public.tickets set status = 'selesai' where id = v_f.ticket_id;
    elsif p_result = 'belum_bisa' then
      update public.tickets
         set status = 'ditangani', reopen_count = reopen_count + 1
       where id = v_f.ticket_id;
    end if;
  end if;

  -- Pelanggan mau perpanjang: penarikan batal, ditahan beberapa hari
  if coalesce(p_will_renew, false) then
    update public.device_pickups
       set status = 'batal',
           hold_until = v_today + v_hold,
           note = concat_ws(' · ', nullif(note, ''), 'Pelanggan mau perpanjang (follow-up #' || v_f.id || ')')
     where status in ('perlu_ditarik', 'dijadwalkan')
       and (id = v_f.pickup_id
            or (v_f.pickup_id is null and field_sale_id = v_f.field_sale_id));
    return;
  end if;

  -- Tidak respon / perlu follow-up lagi: buat jadwal berikutnya
  if p_next_date is not null or p_result = 'tidak_respon' then
    insert into public.followups (field_sale_id, ticket_id, pickup_id, assigned_to, created_by, type, due_at)
    values (v_f.field_sale_id, v_f.ticket_id, v_f.pickup_id, v_f.assigned_to, auth.uid(), v_f.type,
            coalesce(p_next_date, v_today + 1));
  end if;
end;
$$;


-- 5. Catat kontak (tombol WA / telepon) ----------------------------------
drop function if exists public.mark_followup_contact(bigint, public.followup_channel);
create function public.mark_followup_contact(p_followup_id bigint, p_channel public.followup_channel)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_f public.followups;
begin
  select * into v_f from public.followups where id = p_followup_id for update;
  if not found then raise exception 'Follow-up tidak ditemukan'; end if;
  if v_f.assigned_to <> auth.uid() and not public.is_admin() then
    raise exception 'Follow-up ini bukan tugas Anda';
  end if;
  if v_f.status <> 'terjadwal' then
    raise exception 'Follow-up ini sudah dicatat';
  end if;
  update public.followups set channel = p_channel, contacted_at = now() where id = v_f.id;
end;
$$;


-- 6. Penarikan -------------------------------------------------------------
-- F-53: petugas mengambil modem sewa (foto wajib)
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
  if v_dev.serial_number <> trim(p_sn) then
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

-- F-54: petugas / admin menandai penarikan gagal (modem tidak ditemukan, dll.)
-- daily_checks tidak membuat penarikan baru untuk modem yang penarikan terakhirnya gagal;
-- admin bisa membuka lagi dengan mengubah statusnya ke perlu_ditarik.
drop function if exists public.fail_pickup(bigint, text);
create function public.fail_pickup(p_pickup_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_p public.device_pickups;
begin
  if coalesce(trim(p_reason), '') = '' then raise exception 'Alasan gagal wajib diisi'; end if;
  select * into v_p from public.device_pickups where id = p_pickup_id for update;
  if not found or v_p.status not in ('perlu_ditarik', 'dijadwalkan') then
    raise exception 'Penarikan tidak ditemukan atau sudah selesai';
  end if;
  if coalesce(v_p.assigned_to, '00000000-0000-0000-0000-000000000000') <> auth.uid() and not public.is_admin() then
    raise exception 'Penarikan ini tidak ditugaskan ke Anda';
  end if;

  update public.device_pickups
     set status = 'gagal', note = concat_ws(' · ', nullif(note, ''), 'Gagal: ' || trim(p_reason))
   where id = v_p.id;
  update public.followups
     set status = 'selesai', notes = coalesce(notes, 'Penarikan gagal'), done_at = now()
   where pickup_id = v_p.id and status = 'terjadwal';
end;
$$;


-- 7. Tukar unit (F-45) -----------------------------------------------------
-- Satu transaksi, baris field_sales yang sama (tiket, follow-up, FAB tetap terhubung):
--  * modem lama -> retur_pelanggan (dicek fisik lewat inspect_returned_device)
--  * modem baru (gudang, atau dibawa oleh sales pemilik pelanggan) -> terjual
--  * field_sales: device_id + photo_device_path baru, match_status kembali menunggu
--  * tiket terkait (opsional) -> menunggu_konfirmasi (trigger membuat follow-up)
drop function if exists public.swap_device(bigint, text, text, text, bigint);
create function public.swap_device(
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

  select * into v_new from public.devices where serial_number = trim(p_new_sn) for update;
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


-- 8. Cek harian ------------------------------------------------------------
--  * Tanggal memakai WIB (pg_cron jalan 17:00 UTC = 00:00 WIB)
--  * Lewati modem dengan penarikan batal yang masih dalam masa tunggu (hold_until >= hari ini)
--  * Lewati modem yang penarikan terakhirnya gagal (admin yang memutuskan)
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
      (r.service_status ilike 'suspend%' or r.service_status ilike 'terminat%')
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


-- 9. Status pelanggan (peta F-31, laporan per sales F-33) ------------------
-- security_invoker: mengikuti RLS user yang membuka (sales hanya pelanggannya).
-- map_status: menunggu (belum cocok laporan), suspended (Suspended/Terminated
-- di tagihan terakhir), aktif (lainnya).
drop view if exists public.v_customer_status;
create view public.v_customer_status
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
         when b.service_status ilike 'suspend%' or b.service_status ilike 'terminat%' then 'suspended'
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


-- 10. Jadwal cek harian (00:00 WIB = 17:00 UTC) ---------------------------
-- Aktifkan pg_cron kalau belum. Kalau tidak bisa dipasang, jadwal dilewati
-- (muncul NOTICE) tanpa menggagalkan migrasi; tombol cek manual tetap ada.
-- cron.schedule dengan nama yang sama memperbarui jadwal lama (aman diulang).
do $do$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      create extension pg_cron;
    exception when others then
      raise notice 'pg_cron tidak bisa diaktifkan (%). Jadwal cek harian dilewati.', sqlerrm;
    end;
  end if;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('airtrack-daily-checks', '0 17 * * *', 'select public.daily_checks()');
  end if;
end
$do$;


-- 11. Hak akses fungsi -----------------------------------------------------
-- Cabut anon/public dari semua fungsi di public, lalu grant authenticated eksplisit.
revoke execute on all functions in schema public from public, anon;

grant execute on function public.record_followup(
  bigint, public.followup_result, public.followup_channel, text, smallint, date, boolean
) to authenticated;
grant execute on function public.mark_followup_contact(bigint, public.followup_channel) to authenticated;
grant execute on function public.confirm_pickup(bigint, text, text, double precision, double precision) to authenticated;
grant execute on function public.fail_pickup(bigint, text) to authenticated;
grant execute on function public.swap_device(bigint, text, text, text, bigint) to authenticated;
grant execute on function public.daily_checks() to authenticated;
-- Dipakai di policy (dievaluasi sebagai user yang login)
grant execute on function public.is_active_pickup_assignee_for_sale(bigint) to authenticated;
grant execute on function public.is_active_pickup_assignee_for_device(bigint) to authenticated;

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

-- 2. Jadwal pg_cron (opsional): harus ada satu baris airtrack-daily-checks, '0 17 * * *'
--   select jobname, schedule, command, active from cron.job where jobname = 'airtrack-daily-checks';
