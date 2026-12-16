-- =====================================================================
-- AirTrack GMU — Status layanan pelanggan dari laporan MyRepublic
--
-- Aturan (keputusan pemilik proyek, 16/12/2026):
--   * Proposed to Dismantle / Disconnected / Terminated -> "dismantle".
--     Modem sewa langsung masuk daftar penarikan saat impor (dan cek harian).
--     Modem beli tidak ditarik, sales mendapat pengingat bayar.
--   * Suspended -> pengingat bayar, tidak pernah ditarik otomatis.
--   * Active -> aktif. Penarikan yang masih "perlu ditarik" (belum dijadwalkan)
--     dibatalkan otomatis kalau laporan terbaru Active lagi.
--   * Pelanggan cocok yang terakhir Active tapi tidak ada di laporan bulan
--     terbaru -> "tidak_bayar" dan mendapat pengingat bayar.
--   * Status selalu dari periode tagihan terbaru FAB itu. Impor bulan lama tidak
--     membuat penarikan, pembatalan, atau pengingat.
--
-- Isi:
--   1. service_class(text): 'dismantle' | 'suspended' | 'aktif'
--   2. latest_billing_period(): periode tagihan terbaru seluruh data
--      (security definer, supaya sama untuk admin dan sales)
--   3. v_customer_status.map_status: menunggu | dismantle | suspended | tidak_bayar | aktif
--   4. reconcile_import: penarikan, pembatalan, pengingat. Hasil jsonb ditambah
--      pickups, pickups_cancelled, reminders.
--   5. daily_checks: penarikan otomatis hanya untuk dismantle (sewa).
--      Pengaturan pickup_after_days tidak dipakai lagi.
-- Tidak ada perubahan tabel.
-- =====================================================================

begin;

-- 1. Golongan status layanan -------------------------------------------------
create or replace function public.service_class(p_status text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_status ilike '%dismantle%' or p_status ilike 'disconnect%' or p_status ilike 'terminat%' then 'dismantle'
    when p_status ilike 'suspend%' then 'suspended'
    else 'aktif'
  end;
$$;

-- 2. Periode tagihan terbaru -------------------------------------------------
create or replace function public.latest_billing_period()
returns date
language sql
stable
security definer
set search_path = public
as $$
  select max(period) from public.monthly_billings;
$$;

-- 3. Status pelanggan --------------------------------------------------------
-- Kolom sama dengan versi 20261216000000; hanya nilai map_status yang bertambah.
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
         when public.service_class(b.service_status) = 'dismantle' then 'dismantle'
         when public.service_class(b.service_status) = 'suspended' then 'suspended'
         when b.period < public.latest_billing_period() then 'tidak_bayar'
         else 'aktif'
       end              as map_status,
       (select count(*) from public.tickets t
         where t.field_sale_id = fs.id and t.status <> 'selesai')::int as open_tickets,
       fs.is_legacy,
       (fs.is_legacy and (fs.customer_phone is null or fs.address is null or fs.lat is null
                          or fs.photo_house_path is null or fs.photo_device_path is null)) as incomplete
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

-- 4. reconcile_import ---------------------------------------------------------
create or replace function public.reconcile_import(p_import_batch_id bigint, p_create_legacy boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r           record;
  v_dev       public.devices;
  v_fs        public.field_sales;
  v_code      text;
  v_cpe       text;
  v_cpe_type  public.ownership_type;
  v_sales     uuid;
  v_area      bigint;
  v_plan      bigint;
  v_city      text;
  v_today     date := (now() at time zone 'Asia/Jakarta')::date;
  v_matched   int := 0;
  v_total     int := 0;
  v_legacy    int := 0;
  v_no_sales  int := 0;
  v_unk_cpe   int := 0;
  v_unmapped  jsonb := '{}'::jsonb;
  v_closed    int := 0;
  v_n         int;
  v_period    date;
  v_pickup_id bigint;
  v_pickups   int := 0;
  v_unpicked  int := 0;
  v_reminders int := 0;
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

    -- SN sekarang ada di stok: tutup pengecualian SN asing untuk FAB ini
    update public.recon_issues
       set status = 'selesai',
           resolution_note = 'Tertutup otomatis saat impor: SN sudah ada di data stok',
           resolved_by = auth.uid(),
           resolved_at = now()
     where status = 'terbuka' and type = 'sn_asing' and fab_no = r.fab_no;
    get diagnostics v_n = row_count;
    v_closed := v_closed + v_n;

    -- CPE Status terbaru (dipakai untuk pelanggan baru legacy dan cek sewa/beli)
    select cpe_status into v_cpe from public.monthly_billings
     where fab_no = r.fab_no order by period desc limit 1;
    v_cpe_type := case when v_cpe ilike '%rent%' then 'sewa'::public.ownership_type
                       when v_cpe ilike '%buy%'  then 'beli'::public.ownership_type
                  end;

    select * into v_fs from public.field_sales where device_id = v_dev.id and sale_status = 'aktif';
    if not found then
      if p_create_legacy and v_dev.status in ('aktif', 'terjual') then
        select id into v_sales from public.profiles
         where r.sales_agent_code is not null and sales_agent_code = r.sales_agent_code;
        v_city := nullif(btrim(r.city), '');
        v_area := null;
        if v_city is not null then
          select area_id into v_area from public.city_area_map
           where lower(btrim(city_name)) = lower(v_city);
        end if;
        if v_area is null then
          v_unmapped := jsonb_set(v_unmapped, array[coalesce(v_city, '(kosong)')],
                                  to_jsonb(coalesce((v_unmapped ->> coalesce(v_city, '(kosong)'))::int, 0) + 1));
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
          (coalesce(r.activation_date, r.order_date, v_today)::timestamp at time zone 'Asia/Jakarta'),
          true
        );

        if v_dev.status = 'terjual' then
          update public.devices set status = 'aktif' where id = v_dev.id;
          perform public.log_movement(v_dev.id, 'aktif', 'terjual', 'aktif', null, null,
                                      'Pelanggan lama, FAB ' || r.fab_no);
        end if;

        update public.recon_issues
           set status = 'selesai',
               resolution_note = 'Dibuat sebagai pelanggan lama saat impor',
               resolved_by = auth.uid(),
               resolved_at = now()
         where status = 'terbuka' and type = 'belum_diinput' and fab_no = r.fab_no;

        v_legacy := v_legacy + 1;
        v_matched := v_matched + 1;
        if v_sales is null then v_no_sales := v_no_sales + 1; end if;
        if v_cpe_type is null then v_unk_cpe := v_unk_cpe + 1; end if;
        continue;
      end if;

      perform public.add_recon_issue('belum_diinput', r.fab_no, null, r.sn_cpe,
                                     'SN ada di laporan tapi belum diinput penjualannya oleh sales');
      continue;
    end if;

    select sales_agent_code into v_code from public.profiles where id = v_fs.sales_id;

    -- Penjualan sudah diinput: tutup pengecualian belum diinput untuk FAB ini
    update public.recon_issues
       set status = 'selesai',
           resolution_note = 'Tertutup otomatis saat impor: penjualan sudah diinput sales',
           resolved_by = auth.uid(),
           resolved_at = now()
     where status = 'terbuka' and type = 'belum_diinput' and fab_no = r.fab_no;
    get diagnostics v_n = row_count;
    v_closed := v_closed + v_n;

    if not v_fs.is_legacy and v_code is distinct from r.sales_agent_code then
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
    if v_cpe_type is not null and v_cpe_type <> v_fs.ownership_type then
      perform public.add_recon_issue('jenis_beda', r.fab_no, v_fs.id, r.sn_cpe,
        format('Input sales %s, CPE Status laporan %s', v_fs.ownership_type, v_cpe));
    end if;
  end loop;

  -- Status layanan hanya dari baris tagihan batch ini yang merupakan periode terbaru
  -- FAB-nya. Impor bulan lama tidak mengubah keadaan pelanggan sekarang.

  -- A. Dismantle / Disconnected / Terminated + sewa: masuk daftar penarikan
  for r in
    select fs.id as field_sale_id, fs.device_id, fs.sales_id, b.period, b.service_status
      from public.monthly_billings b
      join public.field_sales fs on fs.fab_no = b.fab_no and fs.sale_status = 'aktif'
      join public.devices d on d.id = fs.device_id and d.status in ('aktif', 'terjual')
     where b.import_batch_id = p_import_batch_id
       and b.period = (select max(mb.period) from public.monthly_billings mb where mb.fab_no = b.fab_no)
       and public.service_class(b.service_status) = 'dismantle'
       and fs.ownership_type = 'sewa'
  loop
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
            format('Laporan MyRepublic %s: %s', to_char(r.period, 'MM/YYYY'), r.service_status))
    returning id into v_pickup_id;

    if r.sales_id is not null then
      insert into public.followups (field_sale_id, pickup_id, assigned_to, created_by, type, due_at)
      values (r.field_sale_id, v_pickup_id, r.sales_id, auth.uid(), 'tawar_perpanjangan', v_today);
    end if;
    v_pickups := v_pickups + 1;
  end loop;

  -- B. Active lagi: penarikan yang belum dijadwalkan dibatalkan.
  --    Tugas tawar perpanjangan yang belum dikerjakan ikut dihapus.
  with p as (
    select p.id
      from public.device_pickups p
      join public.field_sales fs on fs.id = p.field_sale_id and fs.sale_status = 'aktif'
      join public.monthly_billings b on b.fab_no = fs.fab_no and b.import_batch_id = p_import_batch_id
     where p.status = 'perlu_ditarik'
       and b.period = (select max(mb.period) from public.monthly_billings mb where mb.fab_no = b.fab_no)
       and public.service_class(b.service_status) = 'aktif'
  ), del as (
    delete from public.followups f
     using p
     where f.pickup_id = p.id and f.status = 'terjadwal' and f.type = 'tawar_perpanjangan'
  )
  update public.device_pickups
     set status = 'batal',
         note = concat_ws(' · ', nullif(note, ''), 'Dibatalkan otomatis: aktif lagi di laporan MyRepublic')
   where id in (select id from p);
  get diagnostics v_unpicked = row_count;

  -- C. Pengingat bayar: Suspended, Dismantle untuk modem beli, atau Active tapi belum PAID
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at)
  select distinct fs.id, fs.sales_id, auth.uid(), 'reminder_bayar'::public.followup_type, v_today
    from public.monthly_billings b
    join public.field_sales fs on fs.fab_no = b.fab_no and fs.sale_status = 'aktif'
   where b.import_batch_id = p_import_batch_id
     and b.period = (select max(mb.period) from public.monthly_billings mb where mb.fab_no = b.fab_no)
     and fs.sales_id is not null
     and (public.service_class(b.service_status) = 'suspended'
          or (public.service_class(b.service_status) = 'dismantle' and fs.ownership_type <> 'sewa')
          or (public.service_class(b.service_status) = 'aktif' and coalesce(upper(b.invoice_status), '') <> 'PAID'))
     and not exists (
       select 1 from public.followups f
        where f.field_sale_id = fs.id and f.type = 'reminder_bayar' and f.status = 'terjadwal');
  get diagnostics v_n = row_count;
  v_reminders := v_reminders + v_n;

  -- D. Tidak bayar: hanya saat mengimpor bulan terbaru. Pelanggan cocok yang terakhir
  --    Active tapi tidak ada di laporan bulan ini mendapat pengingat bayar.
  select period into v_period from public.import_batches where id = p_import_batch_id;
  if v_period is not null and v_period >= public.latest_billing_period() then
    insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at)
    select fs.id, fs.sales_id, auth.uid(), 'reminder_bayar'::public.followup_type, v_today
      from public.field_sales fs
      join lateral (
        select mb.period, mb.service_status from public.monthly_billings mb
         where mb.fab_no = fs.fab_no order by mb.period desc limit 1
      ) lb on true
     where fs.sale_status = 'aktif'
       and fs.match_status = 'cocok'
       and fs.sales_id is not null
       and lb.period < v_period
       and public.service_class(lb.service_status) = 'aktif'
       and not exists (
         select 1 from public.followups f
          where f.field_sale_id = fs.id and f.type = 'reminder_bayar' and f.status = 'terjadwal');
    get diagnostics v_n = row_count;
    v_reminders := v_reminders + v_n;
  end if;

  update public.import_batches
     set rows_total = v_total, rows_matched = v_matched
   where id = p_import_batch_id;

  return jsonb_build_object(
    'matched',            v_matched,
    'legacy',             v_legacy,
    'legacy_no_sales',    v_no_sales,
    'legacy_unknown_cpe', v_unk_cpe,
    'closed',             v_closed,
    'pickups',            v_pickups,
    'pickups_cancelled',  v_unpicked,
    'reminders',          v_reminders,
    'unmapped_cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', k, 'count', v::int) order by v::int desc, k)
        from jsonb_each_text(v_unmapped) as e(k, v)), '[]'::jsonb)
  );
end;
$$;

-- 5. daily_checks ------------------------------------------------------------
create or replace function public.daily_checks()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stale_days  int := public.setting_int('unmatched_alert_days', 7);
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

  -- 2. Modem sewa yang di laporan terbaru Dismantle/Disconnected/Terminated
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
    -- Hanya Proposed to Dismantle / Disconnected / Terminated. Suspended cukup diingatkan.
    continue when public.service_class(r.service_status) <> 'dismantle';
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
            format('Laporan MyRepublic %s: %s', to_char(r.period, 'MM/YYYY'), r.service_status))
    returning id into v_pickup_id;

    if r.sales_id is not null then
      insert into public.followups (field_sale_id, pickup_id, assigned_to, type, due_at)
      values (r.field_sale_id, v_pickup_id, r.sales_id, 'tawar_perpanjangan', v_today);
    end if;
  end loop;
end;
$$;

revoke execute on function public.service_class(text) from public, anon;
revoke execute on function public.latest_billing_period() from public, anon;
revoke execute on function public.reconcile_import(bigint, boolean) from public, anon;
revoke execute on function public.daily_checks() from public, anon;
grant execute on function public.service_class(text) to authenticated;
grant execute on function public.latest_billing_period() to authenticated;
grant execute on function public.reconcile_import(bigint, boolean) to authenticated;
grant execute on function public.daily_checks() to authenticated;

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

-- 2. Sebaran status pelanggan sekarang
select map_status, count(*) from public.v_customer_status group by 1 order by 1;
