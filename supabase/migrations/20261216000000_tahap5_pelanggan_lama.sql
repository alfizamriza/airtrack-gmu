-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 5c: pelanggan lama (legacy) dari laporan
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261215000000_tahap5_laporan_performa_harian.sql.
-- Aman dijalankan ulang (if not exists, drop ... if exists, on conflict,
-- create or replace).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. field_sales.is_legacy; kolom data pelanggan dan sales boleh kosong
--      untuk baris legacy (check constraint menggantikan NOT NULL)
--   2. guard_field_sales_update: sales pemilik boleh melengkapi data legacy
--      kapan saja (tanpa batas 24 jam); kolom kunci tetap hanya admin
--   3. Fungsi yang membuat follow-up melewati pelanggan tanpa sales
--      (on_ticket_status_change, daily_checks)
--   4. Tabel city_area_map (city laporan -> area) + isi awal
--   5. areas.center_lat / center_lng + isi awal (perkiraan pusat kota/kabupaten)
--   6. reconcile_import(bigint, boolean): opsi buat pelanggan lama untuk SN
--      yang ada di stok tapi belum punya penjualan aktif; hasil berupa jsonb
--   7. v_customer_status: kolom is_legacy dan incomplete ditambahkan di akhir
--   8. Hak akses + query cek
--
-- Kolom yang boleh kosong untuk legacy: customer_phone, address, lat, lng,
-- photo_house_path, photo_device_path, sales_id, installed_by.
-- installed_by ikut boleh kosong karena sales pemasang pelanggan lama tidak diketahui.
-- sell_device tidak berubah: penjualan baru tetap wajib lengkap (is_legacy = false).
-- =====================================================================

begin;


-- 1. field_sales legacy --------------------------------------------------------
alter table public.field_sales add column if not exists is_legacy boolean not null default false;

alter table public.field_sales
  alter column customer_phone    drop not null,
  alter column address           drop not null,
  alter column lat               drop not null,
  alter column lng               drop not null,
  alter column photo_house_path  drop not null,
  alter column photo_device_path drop not null,
  alter column sales_id          drop not null,
  alter column installed_by      drop not null;

alter table public.field_sales drop constraint if exists field_sales_complete_check;
alter table public.field_sales add constraint field_sales_complete_check check (
  is_legacy or (
    customer_phone is not null and address is not null
    and lat is not null and lng is not null
    and photo_house_path is not null and photo_device_path is not null
    and sales_id is not null and installed_by is not null
  )
);

-- Koordinat selalu berpasangan
alter table public.field_sales drop constraint if exists field_sales_latlng_pair;
alter table public.field_sales add constraint field_sales_latlng_pair check ((lat is null) = (lng is null));

create index if not exists field_sales_legacy_no_sales_idx
  on public.field_sales (id) where is_legacy and sales_id is null and sale_status = 'aktif';


-- 2. Guard update: pelanggan legacy boleh dilengkapi kapan saja --------------
create or replace function public.guard_field_sales_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or public.is_admin() then
    return new;
  end if;
  -- Data pelanggan lama dilengkapi sales pemilik tanpa batas waktu
  if not old.is_legacy and old.sold_at < now() - interval '24 hours' then
    raise exception 'Data penjualan hanya bisa diubah sales maksimal 24 jam setelah input';
  end if;
  if new.device_id      is distinct from old.device_id
  or new.sales_id       is distinct from old.sales_id
  or new.installed_by   is distinct from old.installed_by
  or new.fab_no         is distinct from old.fab_no
  or new.match_status   is distinct from old.match_status
  or new.sale_status    is distinct from old.sale_status
  or new.sold_at        is distinct from old.sold_at
  or new.is_legacy      is distinct from old.is_legacy then
    raise exception 'Kolom ini hanya bisa diubah admin';
  end if;
  return new;
end;
$$;


-- 3. Follow-up hanya untuk pelanggan yang punya sales --------------------------
-- Sama dengan versi schema.sql, kecuali follow-up dilewati kalau pelanggan
-- belum punya sales (pelanggan lama tanpa kode sales yang cocok).
create or replace function public.on_ticket_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sales uuid;
begin
  if new.status is distinct from old.status then
    if new.status = 'menunggu_konfirmasi' then
      select sales_id into v_sales from public.field_sales where id = new.field_sale_id;
      if v_sales is not null then
        insert into public.followups (field_sale_id, ticket_id, assigned_to, created_by, type, due_at)
        values (new.field_sale_id, new.id, v_sales, auth.uid(), 'konfirmasi_perbaikan', current_date);
      end if;
    elsif new.status = 'selesai' then
      new.resolved_at := now();
    elsif old.status = 'selesai' then
      new.resolved_at := null;
      new.reopen_count := old.reopen_count + 1;
    end if;
  end if;
  return new;
end;
$$;

-- Sama dengan versi 20261211000000, kecuali follow-up tawar perpanjangan
-- dilewati untuk pelanggan tanpa sales (penarikan tetap dibuat).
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

    if r.sales_id is not null then
      insert into public.followups (field_sale_id, pickup_id, assigned_to, type, due_at)
      values (r.field_sale_id, v_pickup_id, r.sales_id, 'tawar_perpanjangan', v_today);
    end if;
  end loop;
end;
$$;


-- 4. Pemetaan city laporan -> area -------------------------------------------
create table if not exists public.city_area_map (
  id          bigint generated always as identity primary key,
  city_name   text not null check (char_length(btrim(city_name)) between 2 and 100),
  area_id     bigint not null references public.areas (id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- Dicocokkan tanpa beda huruf besar/kecil dan spasi di ujung
create unique index if not exists city_area_map_city_key on public.city_area_map (lower(btrim(city_name)));

drop trigger if exists city_area_map_updated_at on public.city_area_map;
create trigger city_area_map_updated_at before update on public.city_area_map
  for each row execute function public.set_updated_at();

alter table public.city_area_map enable row level security;
drop policy if exists "admin kelola" on public.city_area_map;
create policy "admin kelola" on public.city_area_map for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.city_area_map from anon, public;
grant select, insert, update, delete on public.city_area_map to authenticated;

-- Isi awal. Area yang namanya tidak ada dilewati.
insert into public.city_area_map (city_name, area_id)
select v.city, a.id
  from (values
    ('Kota Banda Aceh',            'Banda Aceh'),
    ('Kabupaten Bireuen',          'Bireuen'),
    ('Kota Lhokseumawe',           'Lhokseumawe'),
    ('Kota Langsa',                'Langsa'),
    ('Kabupaten Aceh Tamiang',     'Aceh Tamiang (Timur)'),
    ('Kabupaten Aceh Utara',       'Aceh Utara'),
    ('Kabupaten Pidie Jaya',       'Pidie Jaya'),
    ('Kabupaten Pidie',            'Pidie'),
    ('Kabupaten Aceh Barat Daya',  'Abdya'),
    ('Kota Subulussalam',          'Subulussalam'),
    ('Kabupaten Aceh Singkil',     'Aceh Singkil'),
    ('Kabupaten Aceh Barat',       'Aceh Barat')
  ) as v(city, area_name)
  join public.areas a on a.name = v.area_name
on conflict (lower(btrim(city_name))) do nothing;


-- 5. Titik pusat area (untuk lingkaran "belum ada GPS" di peta) ---------------
alter table public.areas
  add column if not exists center_lat double precision,
  add column if not exists center_lng double precision;

alter table public.areas drop constraint if exists areas_center_check;
alter table public.areas add constraint areas_center_check check (
  (center_lat is null) = (center_lng is null)
  and (center_lat is null or center_lat between -90 and 90)
  and (center_lng is null or center_lng between -180 and 180)
);

-- Isi awal hanya untuk area yang belum punya titik pusat
update public.areas a set center_lat = v.lat, center_lng = v.lng
  from (values
    ('Banda Aceh',           5.5483, 95.3238),
    ('Bireuen',              5.2030, 96.7009),
    ('Lhokseumawe',          5.1801, 97.1507),
    ('Langsa',               4.4683, 97.9683),
    ('Aceh Tamiang (Timur)', 4.2789, 98.0544),
    ('Aceh Utara',           5.0510, 97.3190),
    ('Pidie Jaya',           5.2410, 96.2470),
    ('Pidie',                5.3840, 95.9600),
    ('Abdya',                3.7400, 96.8320),
    ('Subulussalam',         2.6420, 98.0010),
    ('Aceh Singkil',         2.2800, 97.7900),
    ('Aceh Barat',           4.1440, 96.1260)
  ) as v(name, lat, lng)
 where a.name = v.name and a.center_lat is null;


-- 6. reconcile_import dengan opsi pelanggan lama ------------------------------
-- Sama dengan versi 20261211000000, kecuali:
--  * p_create_legacy = true: SN yang ada di stok (status aktif/terjual) tapi
--    belum punya penjualan aktif dibuatkan field_sales legacy:
--      nama = customer_name_masked, alamat = city, area dari city_area_map,
--      sales_id = profil dengan sales_agent_code yang sama (atau kosong),
--      sewa/beli dari CPE Status terbaru (Rent = sewa, Buy = beli, selain itu sewa),
--      paket dari plans.name yang sama dengan kolom plan (atau kosong),
--      sold_at = tanggal aktivasi (atau tanggal order), match_status = cocok.
--    Tanpa pengecualian belum_diinput dan tanpa follow-up cek instalasi/sapa.
--    Pengecualian belum_diinput lama yang masih terbuka untuk FAB itu ditutup.
--  * Pelanggan legacy tidak dibandingkan kode salesnya (kode di laporan lama
--    tidak selalu sales yang menjual), jadi tidak membuat sales_beda.
--  * Reminder bayar hanya untuk pelanggan yang punya sales.
--  * Hasil jsonb: matched, legacy, legacy_no_sales, legacy_unknown_cpe,
--    unmapped_cities [{city, count}].
drop function if exists public.reconcile_import(bigint);
drop function if exists public.reconcile_import(bigint, boolean);
create function public.reconcile_import(p_import_batch_id bigint, p_create_legacy boolean default false)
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

  -- F-37: pelanggan dengan layanan berhenti / belum PAID masuk daftar follow-up
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at)
  select fs.id, fs.sales_id, auth.uid(), 'reminder_bayar', current_date
    from public.monthly_billings b
    join public.field_sales fs on fs.fab_no = b.fab_no and fs.sale_status = 'aktif'
   where b.import_batch_id = p_import_batch_id
     and fs.sales_id is not null
     and (public.is_service_stopped(b.service_status) or coalesce(upper(b.invoice_status), '') <> 'PAID')
     and not exists (
       select 1 from public.followups f
        where f.field_sale_id = fs.id and f.type = 'reminder_bayar' and f.status = 'terjadwal');

  update public.import_batches
     set rows_total = v_total, rows_matched = v_matched
   where id = p_import_batch_id;

  return jsonb_build_object(
    'matched',            v_matched,
    'legacy',             v_legacy,
    'legacy_no_sales',    v_no_sales,
    'legacy_unknown_cpe', v_unk_cpe,
    'unmapped_cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', k, 'count', v::int) order by v::int desc, k)
        from jsonb_each_text(v_unmapped) as e(k, v)), '[]'::jsonb)
  );
end;
$$;


-- 7. Status pelanggan --------------------------------------------------------
-- Kolom sama dengan versi 20261211000000, ditambah is_legacy dan incomplete di
-- akhir (create or replace view hanya boleh menambah kolom di belakang).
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


-- 8. Hak akses fungsi --------------------------------------------------------
revoke execute on function public.reconcile_import(bigint, boolean) from public, anon;
grant execute on function public.reconcile_import(bigint, boolean) to authenticated;
revoke execute on function public.guard_field_sales_update() from public, anon, authenticated;
revoke execute on function public.on_ticket_status_change() from public, anon, authenticated;
revoke execute on function public.daily_checks() from public, anon;
grant execute on function public.daily_checks() to authenticated;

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

-- 2. Pemetaan city (opsional): harus 12 baris
--   select m.city_name, a.name from public.city_area_map m join public.areas a on a.id = m.area_id order by 1;

-- 3. Titik pusat area (opsional): 12 area terisi
--   select name, center_lat, center_lng from public.areas order by sort_order;
