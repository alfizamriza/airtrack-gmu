-- =====================================================================
-- AirTrack GMU — Skema database Supabase
-- Tracking modem MyRepublic Air, PT Global Mandiri USK
--
-- Cara pakai:
--   1. Supabase Dashboard > SQL Editor > New query
--   2. Tempel seluruh isi file ini, klik Run (sekali saja, di project baru)
--   3. Authentication > Sign In / Providers: MATIKAN "Allow new users to sign up"
--      (akun hanya dibuat admin lewat aplikasi / service role)
--   4. Buat admin pertama: lihat bagian paling bawah file ini
-- =====================================================================


-- =====================================================================
-- 1. ENUM
-- =====================================================================

create type public.user_role        as enum ('admin', 'sales');
create type public.device_status    as enum ('gudang', 'dibawa', 'terjual', 'aktif', 'retur_pelanggan', 'rusak');
create type public.movement_type    as enum ('masuk', 'keluar', 'transfer', 'retur', 'terjual', 'batal_jual',
                                             'aktif', 'tarik', 'cek_layak', 'rusak', 'pindah_pelanggan');
create type public.batch_status     as enum ('terbuka', 'selesai');
create type public.request_type     as enum ('transfer', 'retur');
create type public.request_status   as enum ('menunggu', 'diterima', 'ditolak', 'batal');
create type public.ownership_type   as enum ('sewa', 'beli');
create type public.match_status     as enum ('menunggu', 'cocok', 'beda');
create type public.sale_status      as enum ('aktif', 'dibatalkan');
create type public.followup_type    as enum ('cek_instalasi', 'sapa', 'reminder_bayar',
                                             'konfirmasi_perbaikan', 'tawar_perpanjangan');
create type public.followup_channel as enum ('wa', 'telepon', 'kunjungan');
create type public.followup_result  as enum ('respon', 'tidak_respon', 'sudah_bisa', 'belum_bisa');
create type public.followup_status  as enum ('terjadwal', 'selesai');
create type public.ticket_category  as enum ('wifi_tidak_konek', 'sinyal_lemah', 'lambat', 'modem_rusak', 'lainnya');
create type public.ticket_status    as enum ('baru', 'ditangani', 'menunggu_konfirmasi', 'selesai');
create type public.pickup_status    as enum ('perlu_ditarik', 'dijadwalkan', 'ditarik', 'batal', 'gagal');
create type public.recon_type       as enum ('sn_asing', 'belum_diinput', 'sales_beda', 'belum_di_laporan', 'jenis_beda');
create type public.recon_status     as enum ('terbuka', 'selesai');


-- =====================================================================
-- 2. TABEL MASTER
-- =====================================================================

create table public.areas (
  id          bigint generated always as identity primary key,
  name        text not null unique,                 -- contoh: Kabupaten Bireuen
  created_at  timestamptz not null default now()
);

create table public.asms (
  id          bigint generated always as identity primary key,
  asm_code    text not null unique,                 -- contoh: 7000123
  asm_name    text not null,                        -- contoh: KOTA BANDA ACEH - KHALIDI HD
  bsm_code    text,                                 -- contoh: 7000122
  bsm_name    text,                                 -- contoh: PT GLOBAL MANDIRI USK
  created_at  timestamptz not null default now()
);

-- Satu baris per akun login (auth.users). Dibuat otomatis oleh trigger.
create table public.profiles (
  id                    uuid primary key references auth.users (id) on delete restrict,
  full_name             text not null,
  role                  public.user_role not null default 'sales',
  sales_agent_code      text unique,                -- kode sales MyRepublic, contoh 7000128
  phone                 text,
  area_id               bigint references public.areas (id),
  asm_id                bigint references public.asms (id),
  must_change_password  boolean not null default true,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.materials (
  id             bigint generated always as identity primary key,
  material_code  text not null unique,              -- contoh: 100002650
  name           text not null,                     -- contoh: CPE ZTE MC8501 (FWA)
  created_at     timestamptz not null default now()
);

create table public.plans (
  id                bigint generated always as identity primary key,
  name              text not null unique,           -- contoh: Rent Air100 Hemat
  price_before_tax  integer,                        -- contoh: 115000
  is_active         boolean not null default true,
  created_at        timestamptz not null default now()
);

-- Pengaturan yang bisa diubah admin
create table public.app_settings (
  key         text primary key,
  value       text not null,
  description text
);


-- =====================================================================
-- 3. TABEL STOK DAN MODEM
-- =====================================================================

create table public.stock_batches (
  id            bigint generated always as identity primary key,
  po_number     text not null,
  received_at   date not null default current_date,
  qty_expected  integer not null check (qty_expected >= 0),
  status        public.batch_status not null default 'terbuka',
  note          text,
  created_by    uuid references public.profiles (id),
  created_at    timestamptz not null default now()
);

-- Validasi IMEI: 15 digit + cek Luhn
create or replace function public.imei_valid(p_imei text)
returns boolean
language plpgsql
immutable
as $$
declare
  v_sum   int := 0;
  v_digit int;
  i       int;
begin
  if p_imei is null or p_imei !~ '^[0-9]{15}$' then
    return false;
  end if;
  for i in 1..15 loop
    v_digit := substr(p_imei, i, 1)::int;
    if i % 2 = 0 then
      v_digit := v_digit * 2;
      if v_digit > 9 then v_digit := v_digit - 9; end if;
    end if;
    v_sum := v_sum + v_digit;
  end loop;
  return v_sum % 10 = 0;
end;
$$;

create table public.devices (
  id             bigint generated always as identity primary key,
  serial_number  text not null unique,              -- contoh: 323961966677
  imei           text unique check (imei is null or public.imei_valid(imei)),
  material_id    bigint not null references public.materials (id),
  batch_id       bigint references public.stock_batches (id),
  holder_id      uuid references public.profiles (id),   -- null = di gudang
  status         public.device_status not null default 'gudang',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.device_movements (
  id            bigint generated always as identity primary key,
  device_id     bigint not null references public.devices (id),
  type          public.movement_type not null,
  from_status   public.device_status,
  to_status     public.device_status,
  from_user_id  uuid references public.profiles (id),
  to_user_id    uuid references public.profiles (id),
  actor_id      uuid references public.profiles (id),
  note          text,
  lat           double precision,
  lng           double precision,
  created_at    timestamptz not null default now()
);

-- Permintaan transfer antar sales / retur ke gudang
create table public.device_requests (
  id            bigint generated always as identity primary key,
  type          public.request_type not null,
  device_id     bigint not null references public.devices (id),
  from_user_id  uuid not null references public.profiles (id),
  to_user_id    uuid references public.profiles (id),     -- null untuk retur
  status        public.request_status not null default 'menunggu',
  note          text,
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  responded_by  uuid references public.profiles (id)
);


-- =====================================================================
-- 4. TABEL LAPORAN MYREPUBLIC (hasil impor admin)
-- =====================================================================

create table public.import_batches (
  id            bigint generated always as identity primary key,
  file_name     text not null,
  period        date not null,                      -- hari pertama bulan laporan, contoh 2026-11-01
  rows_total    integer not null default 0,
  rows_matched  integer not null default 0,
  imported_by   uuid references public.profiles (id),
  created_at    timestamptz not null default now()
);

-- Data yang tetap untuk setiap pelanggan (satu baris per FAB No)
-- sn_cpe sengaja TIDAK diberi foreign key: laporan bisa berisi SN yang belum
-- ada di stok, dan itu dicatat sebagai pengecualian rekonsiliasi.
create table public.subscriptions (
  fab_no                text primary key,           -- FAB No.
  subscription_id       text unique,
  order_id              text,
  work_order_number     text,
  customer_name_masked  text,                       -- kolom "name", tersamar dari MyRepublic
  order_date            date,
  order_type            text,
  order_status          text,
  sales_agent_code      text,
  sales_agent_name      text,
  plan                  text,
  asm_code              text,
  bsm_code              text,
  site_name             text,
  city                  text,
  delivery_status       text,
  delivery_type         text,
  service_activation_date date,
  activation_date       date,
  sn_cpe                text,
  imsi                  text,
  msisdn                text,
  import_batch_id       bigint references public.import_batches (id),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

-- Data yang berubah tiap bulan (satu baris per FAB No per bulan)
create table public.monthly_billings (
  id                  bigint generated always as identity primary key,
  fab_no              text not null references public.subscriptions (fab_no) on update cascade,
  period              date not null,                -- hari pertama bulan, contoh 2026-11-01
  month_label         text,                         -- kolom "month", contoh November
  service_status      text,                         -- contoh: Suspended
  invoice_amount      integer,
  invoice_status      text,                         -- contoh: PAID
  payment_amount      integer,
  payment_method      text,                         -- contoh: DANA_QRIS
  cpe_status          text,                         -- contoh: Rent CPE
  revenue_before_tax  integer,
  import_batch_id     bigint references public.import_batches (id),
  created_at          timestamptz not null default now(),
  unique (fab_no, period)
);


-- =====================================================================
-- 5. TABEL PENJUALAN, FOLLOW-UP, KELUHAN, PENARIKAN, REKONSILIASI
-- =====================================================================

-- Penjualan yang diinput sales di lapangan = data pelanggan
create table public.field_sales (
  id                 bigint generated always as identity primary key,
  device_id          bigint not null references public.devices (id),
  sales_id           uuid not null references public.profiles (id),  -- pemilik pelanggan sekarang
  installed_by       uuid not null references public.profiles (id),  -- sales yang memasang
  plan_id            bigint references public.plans (id),
  ownership_type     public.ownership_type not null default 'sewa',
  customer_name      text not null,
  customer_phone     text not null,
  nik_last4          text check (nik_last4 is null or nik_last4 ~ '^[0-9]{4}$'),
  address            text not null,
  village            text,
  area_id            bigint references public.areas (id),
  lat                double precision not null check (lat between -90 and 90),
  lng                double precision not null check (lng between -180 and 180),
  gps_accuracy_m     real,
  location_manual    boolean not null default false,
  photo_house_path   text not null,
  photo_device_path  text not null,
  fab_no             text references public.subscriptions (fab_no) on update cascade,
  match_status       public.match_status not null default 'menunggu',
  sale_status        public.sale_status not null default 'aktif',
  cancel_reason      text,
  sold_at            timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table public.tickets (
  id             bigint generated always as identity primary key,
  field_sale_id  bigint not null references public.field_sales (id),
  device_id      bigint references public.devices (id),
  created_by     uuid not null references public.profiles (id),
  category       public.ticket_category not null,
  description    text not null,
  photo_path     text,
  status         public.ticket_status not null default 'baru',
  reopen_count   integer not null default 0,
  admin_note     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  resolved_at    timestamptz
);

create table public.device_pickups (
  id             bigint generated always as identity primary key,
  field_sale_id  bigint not null references public.field_sales (id),
  device_id      bigint not null references public.devices (id),
  reason         text not null,
  status         public.pickup_status not null default 'perlu_ditarik',
  scheduled_at   date,
  assigned_to    uuid references public.profiles (id),
  picked_at      timestamptz,
  photo_path     text,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.followups (
  id                bigint generated always as identity primary key,
  field_sale_id     bigint not null references public.field_sales (id),
  ticket_id         bigint references public.tickets (id),
  pickup_id         bigint references public.device_pickups (id),
  assigned_to       uuid not null references public.profiles (id),
  created_by        uuid references public.profiles (id),
  type              public.followup_type not null,
  channel           public.followup_channel,
  result            public.followup_result,
  notes             text,
  rating            smallint check (rating between 1 and 5),
  due_at            date not null default current_date,
  next_followup_at  date,
  status            public.followup_status not null default 'terjadwal',
  done_at           timestamptz,
  created_at        timestamptz not null default now()
);

create table public.recon_issues (
  id               bigint generated always as identity primary key,
  type             public.recon_type not null,
  fab_no           text references public.subscriptions (fab_no) on update cascade,
  field_sale_id    bigint references public.field_sales (id),
  sn               text,
  detail           text,
  status           public.recon_status not null default 'terbuka',
  resolution_note  text,
  resolved_by      uuid references public.profiles (id),
  resolved_at      timestamptz,
  created_at       timestamptz not null default now()
);


-- =====================================================================
-- 6. INDEKS DAN CONSTRAINT TAMBAHAN
-- =====================================================================

create index devices_holder_idx            on public.devices (holder_id);
create index devices_status_idx            on public.devices (status);
create index device_movements_device_idx   on public.device_movements (device_id, created_at desc);
create index device_requests_device_idx    on public.device_requests (device_id) where status = 'menunggu';
create index subscriptions_sn_idx          on public.subscriptions (sn_cpe);
create index subscriptions_sales_code_idx  on public.subscriptions (sales_agent_code);
create index monthly_billings_period_idx   on public.monthly_billings (period);
create index field_sales_sales_idx         on public.field_sales (sales_id);
create index field_sales_device_idx        on public.field_sales (device_id);
create index field_sales_fab_idx           on public.field_sales (fab_no);
create index followups_assigned_due_idx    on public.followups (assigned_to, due_at) where status = 'terjadwal';
create index tickets_status_idx            on public.tickets (status);
create index pickups_status_idx            on public.device_pickups (status);
create index recon_status_idx              on public.recon_issues (status);

-- Satu modem hanya boleh punya satu penjualan aktif
create unique index field_sales_one_active_per_device
  on public.field_sales (device_id) where sale_status = 'aktif';

-- Satu permintaan menunggu per modem
create unique index device_requests_one_pending
  on public.device_requests (device_id) where status = 'menunggu';

-- Satu tiket terbuka per pelanggan per kategori
create unique index tickets_one_open_per_category
  on public.tickets (field_sale_id, category) where status <> 'selesai';

-- Satu penarikan aktif per modem
create unique index pickups_one_active_per_device
  on public.device_pickups (device_id) where status in ('perlu_ditarik', 'dijadwalkan');


-- =====================================================================
-- 7. FUNGSI BANTU DAN TRIGGER UMUM
-- =====================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_updated_at      before update on public.profiles      for each row execute function public.set_updated_at();
create trigger devices_updated_at       before update on public.devices       for each row execute function public.set_updated_at();
create trigger subscriptions_updated_at before update on public.subscriptions for each row execute function public.set_updated_at();
create trigger field_sales_updated_at   before update on public.field_sales   for each row execute function public.set_updated_at();
create trigger tickets_updated_at       before update on public.tickets       for each row execute function public.set_updated_at();
create trigger pickups_updated_at       before update on public.device_pickups for each row execute function public.set_updated_at();

-- Apakah user yang sedang login adalah admin aktif?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active
  );
$$;

-- Apakah user yang sedang login adalah sales aktif?
create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and is_active
  );
$$;

-- Ambil nilai pengaturan (angka)
create or replace function public.setting_int(p_key text, p_default int)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select value::int from public.app_settings where key = p_key), p_default);
$$;

-- Buat profil otomatis saat akun baru dibuat.
-- role diambil dari app_metadata (hanya bisa diisi service role, aman dari user).
-- Data lain dari user_metadata yang dikirim admin saat membuat akun:
--   { full_name, sales_agent_code, phone, area_id, asm_id }
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role, sales_agent_code, phone, area_id, asm_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    coalesce((new.raw_app_meta_data ->> 'role')::public.user_role, 'sales'),
    nullif(new.raw_user_meta_data ->> 'sales_agent_code', ''),
    nullif(new.raw_user_meta_data ->> 'phone', ''),
    nullif(new.raw_user_meta_data ->> 'area_id', '')::bigint,
    nullif(new.raw_user_meta_data ->> 'asm_id', '')::bigint
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Catat perpindahan modem (dipanggil dari fungsi lain)
create or replace function public.log_movement(
  p_device_id   bigint,
  p_type        public.movement_type,
  p_from_status public.device_status,
  p_to_status   public.device_status,
  p_from_user   uuid default null,
  p_to_user     uuid default null,
  p_note        text default null,
  p_lat         double precision default null,
  p_lng         double precision default null
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.device_movements
    (device_id, type, from_status, to_status, from_user_id, to_user_id, actor_id, note, lat, lng)
  values
    (p_device_id, p_type, p_from_status, p_to_status, p_from_user, p_to_user, auth.uid(), p_note, p_lat, p_lng);
$$;

-- Sales hanya boleh mengubah data pelanggannya sendiri, maksimal 24 jam,
-- dan tidak boleh mengubah kolom kunci.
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
  if old.sold_at < now() - interval '24 hours' then
    raise exception 'Data penjualan hanya bisa diubah sales maksimal 24 jam setelah input';
  end if;
  if new.device_id      is distinct from old.device_id
  or new.sales_id       is distinct from old.sales_id
  or new.installed_by   is distinct from old.installed_by
  or new.fab_no         is distinct from old.fab_no
  or new.match_status   is distinct from old.match_status
  or new.sale_status    is distinct from old.sale_status
  or new.sold_at        is distinct from old.sold_at then
    raise exception 'Kolom ini hanya bisa diubah admin';
  end if;
  return new;
end;
$$;

create trigger field_sales_guard
  before update on public.field_sales
  for each row execute function public.guard_field_sales_update();

-- Catat pemindahan pelanggan ke sales lain (F-57)
create or replace function public.log_customer_reassign()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.sales_id is distinct from old.sales_id then
    perform public.log_movement(new.device_id, 'pindah_pelanggan', null, null,
                                old.sales_id, new.sales_id, 'Pelanggan dipindah ke sales lain');
    update public.followups
       set assigned_to = new.sales_id
     where field_sale_id = new.id and status = 'terjadwal';
  end if;
  return new;
end;
$$;

create trigger field_sales_reassign
  after update of sales_id on public.field_sales
  for each row execute function public.log_customer_reassign();

-- Tiket masuk "menunggu_konfirmasi" -> buat tugas follow-up untuk sales pemilik pelanggan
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
      insert into public.followups (field_sale_id, ticket_id, assigned_to, created_by, type, due_at)
      values (new.field_sale_id, new.id, v_sales, auth.uid(), 'konfirmasi_perbaikan', current_date);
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

create trigger tickets_status_change
  before update of status on public.tickets
  for each row execute function public.on_ticket_status_change();


-- =====================================================================
-- 8. FUNGSI AKSI (dipanggil dari aplikasi lewat supabase.rpc)
--    Semua perubahan status modem lewat fungsi ini, dalam satu transaksi.
-- =====================================================================

-- Sales menandai sudah ganti password
create or replace function public.mark_password_changed()
returns void
language sql
security definer
set search_path = public
as $$
  update public.profiles set must_change_password = false where id = auth.uid();
$$;

-- F-06/F-07: scan modem masuk ke batch PO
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
  if exists (select 1 from public.devices where serial_number = trim(p_sn)) then
    raise exception 'SN % sudah terdaftar', trim(p_sn);
  end if;
  if p_imei is not null and exists (select 1 from public.devices where imei = p_imei) then
    raise exception 'IMEI % sudah terdaftar', p_imei;
  end if;

  insert into public.devices (serial_number, imei, material_id, batch_id, status)
  values (trim(p_sn), p_imei, p_material_id, p_batch_id, 'gudang')
  returning id into v_id;

  perform public.log_movement(v_id, 'masuk', null, 'gudang', null, null, 'Batch PO ' || p_batch_id);
  return v_id;
end;
$$;

-- F-11: serah terima beberapa modem ke sales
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
    select * into v_dev from public.devices where serial_number = trim(v_sn) for update;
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

-- F-13: ajukan transfer modem ke sales lain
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
  select * into v_dev from public.devices where serial_number = trim(p_sn);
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

-- F-13: sales tujuan menerima / menolak transfer
create or replace function public.respond_transfer(p_request_id bigint, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_req public.device_requests;
  v_dev public.devices;
begin
  select * into v_req from public.device_requests where id = p_request_id for update;
  if not found or v_req.type <> 'transfer' or v_req.status <> 'menunggu' then
    raise exception 'Permintaan transfer tidak ditemukan atau sudah diproses';
  end if;
  if v_req.to_user_id <> auth.uid() and not public.is_admin() then
    raise exception 'Hanya sales tujuan yang bisa merespon';
  end if;

  update public.device_requests
     set status = case when p_accept then 'diterima'::public.request_status else 'ditolak'::public.request_status end,
         responded_at = now(), responded_by = auth.uid()
   where id = p_request_id;

  if p_accept then
    select * into v_dev from public.devices where id = v_req.device_id for update;
    if v_dev.status <> 'dibawa' or v_dev.holder_id <> v_req.from_user_id then
      raise exception 'Status modem sudah berubah, transfer dibatalkan';
    end if;
    update public.devices set holder_id = v_req.to_user_id where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'transfer', 'dibawa', 'dibawa', v_req.from_user_id, v_req.to_user_id);
  end if;
end;
$$;

-- F-14: sales mengajukan retur ke gudang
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
  select * into v_dev from public.devices where serial_number = trim(p_sn);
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

-- F-14: admin menerima retur (scan SN fisik)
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
  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status <> 'dibawa' then raise exception 'SN % berstatus %, bukan dibawa', p_sn, v_dev.status; end if;

  update public.devices set status = 'gudang', holder_id = null where id = v_dev.id;
  update public.device_requests
     set status = 'diterima', responded_at = now(), responded_by = auth.uid()
   where device_id = v_dev.id and status = 'menunggu';
  perform public.log_movement(v_dev.id, 'retur', 'dibawa', 'gudang', v_dev.holder_id, null, p_note);
end;
$$;

-- F-15: tandai modem rusak
create or replace function public.mark_damaged(p_sn text, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
  if not found then raise exception 'SN % tidak ditemukan', p_sn; end if;
  if v_dev.status not in ('gudang', 'dibawa', 'retur_pelanggan') then
    raise exception 'SN % berstatus %, tidak bisa ditandai rusak', p_sn, v_dev.status;
  end if;
  update public.devices set status = 'rusak', holder_id = null where id = v_dev.id;
  update public.device_requests set status = 'batal' where device_id = v_dev.id and status = 'menunggu';
  perform public.log_movement(v_dev.id, 'rusak', v_dev.status, 'rusak', v_dev.holder_id, null, p_reason);
end;
$$;

-- F-18 s/d F-22: sales menjual modem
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
  p_photo_device_path text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_dev   public.devices;
  v_id    bigint;
  v_max_m int := public.setting_int('gps_max_accuracy_m', 50);
begin
  if not public.is_active_user() then raise exception 'Akun tidak aktif'; end if;

  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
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

  insert into public.field_sales (
    device_id, sales_id, installed_by, plan_id, ownership_type,
    customer_name, customer_phone, nik_last4, address, village, area_id,
    lat, lng, gps_accuracy_m, location_manual, photo_house_path, photo_device_path
  ) values (
    v_dev.id, auth.uid(), auth.uid(), p_plan_id, p_ownership,
    p_customer_name, p_customer_phone, p_nik_last4, p_address, p_village, p_area_id,
    p_lat, p_lng, p_gps_accuracy, coalesce(p_location_manual, false), p_photo_house_path, p_photo_device_path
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

-- Admin membatalkan penjualan (modem kembali ke sales)
create or replace function public.cancel_sale(p_field_sale_id bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fs  public.field_sales;
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if coalesce(p_reason, '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into v_fs from public.field_sales where id = p_field_sale_id for update;
  if not found or v_fs.sale_status <> 'aktif' then raise exception 'Penjualan tidak ditemukan atau sudah dibatalkan'; end if;
  select * into v_dev from public.devices where id = v_fs.device_id for update;
  if v_dev.status <> 'terjual' then
    raise exception 'Modem sudah berstatus %, tidak bisa dibatalkan', v_dev.status;
  end if;

  update public.field_sales set sale_status = 'dibatalkan', cancel_reason = p_reason where id = v_fs.id;
  update public.followups set status = 'selesai', notes = 'Penjualan dibatalkan', done_at = now()
   where field_sale_id = v_fs.id and status = 'terjadwal';
  update public.devices set status = 'dibawa', holder_id = v_fs.sales_id where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'batal_jual', 'terjual', 'dibawa', null, v_fs.sales_id, p_reason);
end;
$$;

-- F-39/F-44: catat hasil follow-up
create or replace function public.record_followup(
  p_followup_id  bigint,
  p_result       public.followup_result,
  p_channel      public.followup_channel,
  p_notes        text default null,
  p_rating       smallint default null,
  p_next_date    date default null
)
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

  update public.followups
     set result = p_result, channel = p_channel, notes = p_notes, rating = p_rating,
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

  -- Tidak respon / perlu follow-up lagi: buat jadwal berikutnya
  if p_next_date is not null or p_result = 'tidak_respon' then
    insert into public.followups (field_sale_id, ticket_id, pickup_id, assigned_to, created_by, type, due_at)
    values (v_f.field_sale_id, v_f.ticket_id, v_f.pickup_id, v_f.assigned_to, auth.uid(), v_f.type,
            coalesce(p_next_date, current_date + 1));
  end if;
end;
$$;

-- F-53: petugas mengambil modem sewa di rumah pelanggan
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

-- Admin cek fisik modem hasil tarikan / tukar unit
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
  select * into v_dev from public.devices where serial_number = trim(p_sn) for update;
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

-- Admin menarik modem aktif dari pelanggan karena tukar unit (F-45)
create or replace function public.swap_out_device(p_field_sale_id bigint, p_note text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_fs  public.field_sales;
  v_dev public.devices;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  select * into v_fs from public.field_sales where id = p_field_sale_id;
  if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
  select * into v_dev from public.devices where id = v_fs.device_id for update;
  if v_dev.status not in ('terjual', 'aktif') then
    raise exception 'Modem berstatus %, tidak bisa ditukar', v_dev.status;
  end if;
  update public.devices set status = 'retur_pelanggan', holder_id = null where id = v_dev.id;
  perform public.log_movement(v_dev.id, 'tarik', v_dev.status, 'retur_pelanggan', null, null,
                              'Tukar unit: ' || coalesce(p_note, ''));
end;
$$;


-- =====================================================================
-- 9. REKONSILIASI DAN CEK HARIAN
-- =====================================================================

-- Tambah pengecualian kalau belum ada yang terbuka dengan kunci yang sama
create or replace function public.add_recon_issue(
  p_type public.recon_type, p_fab_no text, p_field_sale_id bigint, p_sn text, p_detail text
)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.recon_issues (type, fab_no, field_sale_id, sn, detail)
  select p_type, p_fab_no, p_field_sale_id, p_sn, p_detail
  where not exists (
    select 1 from public.recon_issues
    where status = 'terbuka' and type = p_type
      and fab_no is not distinct from p_fab_no
      and field_sale_id is not distinct from p_field_sale_id
  );
$$;

-- F-28/F-29: jalankan setelah admin selesai upsert subscriptions + monthly_billings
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
  v_matched  int := 0;
  v_total    int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;

  for r in select * from public.subscriptions where import_batch_id = p_import_batch_id loop
    v_total := v_total + 1;

    if coalesce(r.sn_cpe, '') = '' then
      continue;
    end if;

    select * into v_dev from public.devices where serial_number = r.sn_cpe;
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
    if v_cpe is not null and (
         (v_fs.ownership_type = 'sewa' and v_cpe not ilike '%rent%')
      or (v_fs.ownership_type = 'beli' and v_cpe ilike '%rent%')) then
      perform public.add_recon_issue('jenis_beda', r.fab_no, v_fs.id, r.sn_cpe,
        format('Input sales %s, CPE Status laporan %s', v_fs.ownership_type, v_cpe));
    end if;
  end loop;

  -- F-37: pelanggan Suspended / belum PAID masuk daftar follow-up
  insert into public.followups (field_sale_id, assigned_to, created_by, type, due_at)
  select fs.id, fs.sales_id, auth.uid(), 'reminder_bayar', current_date
    from public.monthly_billings b
    join public.field_sales fs on fs.fab_no = b.fab_no and fs.sale_status = 'aktif'
   where b.import_batch_id = p_import_batch_id
     and (b.service_status ilike 'suspend%' or coalesce(upper(b.invoice_status), '') <> 'PAID')
     and not exists (
       select 1 from public.followups f
        where f.field_sale_id = fs.id and f.type = 'reminder_bayar' and f.status = 'terjadwal');

  update public.import_batches
     set rows_total = v_total, rows_matched = v_matched
   where id = p_import_batch_id;

  return v_matched;
end;
$$;

-- Cek harian (dijalankan pg_cron, atau manual oleh admin)
--  * penjualan > N hari belum muncul di laporan  -> pengecualian
--  * modem sewa tidak diperpanjang                -> daftar perlu ditarik + follow-up tawar perpanjangan
create or replace function public.daily_checks()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stale_days  int := public.setting_int('unmatched_alert_days', 7);
  v_pickup_days int := public.setting_int('pickup_after_days', 30);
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
      and r.period + make_interval(days => v_pickup_days) < current_date
    );
    -- Tahan kalau masih ada tiket keluhan terbuka
    continue when exists (select 1 from public.tickets t
                           where t.field_sale_id = r.field_sale_id and t.status <> 'selesai');
    -- Lewati kalau sudah ada penarikan aktif
    continue when exists (select 1 from public.device_pickups p
                           where p.device_id = r.device_id and p.status in ('perlu_ditarik', 'dijadwalkan'));

    insert into public.device_pickups (field_sale_id, device_id, reason)
    values (r.field_sale_id, r.device_id,
            format('Sewa tidak diperpanjang: %s sejak periode %s', r.service_status, to_char(r.period, 'MM/YYYY')))
    returning id into v_pickup_id;

    insert into public.followups (field_sale_id, pickup_id, assigned_to, type, due_at)
    values (r.field_sale_id, v_pickup_id, r.sales_id, 'tawar_perpanjangan', current_date);
  end loop;
end;
$$;


-- =====================================================================
-- 10. VIEW UNTUK DASHBOARD (mengikuti RLS user yang membuka)
-- =====================================================================

create view public.v_device_status_counts
with (security_invoker = true) as
select status, count(*)::int as total
  from public.devices
 group by status;

create view public.v_sales_summary
with (security_invoker = true) as
select p.id as sales_id,
       p.full_name,
       p.sales_agent_code,
       p.area_id,
       p.asm_id,
       (select count(*) from public.devices d where d.holder_id = p.id and d.status = 'dibawa')::int as modem_dipegang,
       (select count(*) from public.field_sales fs where fs.sales_id = p.id and fs.sale_status = 'aktif')::int as pelanggan,
       (select count(*) from public.field_sales fs where fs.sales_id = p.id and fs.sale_status = 'aktif'
                                                    and fs.match_status = 'cocok')::int as pelanggan_cocok,
       (select count(*) from public.tickets t join public.field_sales fs on fs.id = t.field_sale_id
         where fs.sales_id = p.id and t.status <> 'selesai')::int as tiket_terbuka,
       (select count(*) from public.followups f
         where f.assigned_to = p.id and f.status = 'terjadwal' and f.due_at <= current_date)::int as followup_hari_ini
  from public.profiles p
 where p.role = 'sales';

-- Modem dibawa lebih dari N hari tanpa terjual (F-34)
create view public.v_stale_devices
with (security_invoker = true) as
select d.id, d.serial_number, d.holder_id, p.full_name as holder_name,
       (select max(m.created_at) from public.device_movements m
         where m.device_id = d.id and m.type in ('keluar', 'transfer')) as dibawa_sejak
  from public.devices d
  join public.profiles p on p.id = d.holder_id
 where d.status = 'dibawa';


-- =====================================================================
-- 11. ROW LEVEL SECURITY
-- =====================================================================

alter table public.areas            enable row level security;
alter table public.asms             enable row level security;
alter table public.profiles         enable row level security;
alter table public.materials        enable row level security;
alter table public.plans            enable row level security;
alter table public.app_settings     enable row level security;
alter table public.stock_batches    enable row level security;
alter table public.devices          enable row level security;
alter table public.device_movements enable row level security;
alter table public.device_requests  enable row level security;
alter table public.import_batches   enable row level security;
alter table public.subscriptions    enable row level security;
alter table public.monthly_billings enable row level security;
alter table public.field_sales      enable row level security;
alter table public.tickets          enable row level security;
alter table public.device_pickups   enable row level security;
alter table public.followups        enable row level security;
alter table public.recon_issues     enable row level security;

-- Master data: semua user login bisa baca, hanya admin yang menulis
create policy "baca master" on public.areas        for select to authenticated using (true);
create policy "admin kelola" on public.areas       for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "baca master" on public.asms         for select to authenticated using (true);
create policy "admin kelola" on public.asms        for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "baca master" on public.materials    for select to authenticated using (true);
create policy "admin kelola" on public.materials   for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "baca master" on public.plans        for select to authenticated using (true);
create policy "admin kelola" on public.plans       for all    to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "baca master" on public.app_settings for select to authenticated using (true);
create policy "admin kelola" on public.app_settings for all   to authenticated using (public.is_admin()) with check (public.is_admin());

-- Profil: semua staf bisa melihat daftar nama (untuk pilih sales tujuan transfer).
-- Membuat/mengubah profil hanya admin (pembuatan akun lewat service role di server).
create policy "baca profil" on public.profiles for select to authenticated using (true);
create policy "admin kelola profil" on public.profiles for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Stok PO: hanya admin
create policy "admin kelola" on public.stock_batches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Modem: admin semua; sales hanya yang dipegang atau sudah dijual ke pelanggannya.
-- Perubahan status hanya lewat fungsi aksi (tidak ada policy tulis untuk sales).
create policy "admin kelola" on public.devices for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat modem miliknya" on public.devices for select to authenticated
  using (
    holder_id = auth.uid()
    or exists (select 1 from public.field_sales fs
                where fs.device_id = devices.id and fs.sales_id = auth.uid())
  );

create policy "admin lihat" on public.device_movements for select to authenticated using (public.is_admin());
create policy "sales lihat riwayat terkait" on public.device_movements for select to authenticated
  using (from_user_id = auth.uid() or to_user_id = auth.uid() or actor_id = auth.uid());

create policy "admin lihat" on public.device_requests for select to authenticated using (public.is_admin());
create policy "sales lihat permintaannya" on public.device_requests for select to authenticated
  using (from_user_id = auth.uid() or to_user_id = auth.uid());

-- Laporan MyRepublic: admin menulis; sales hanya membaca baris milik pelanggannya
create policy "admin kelola" on public.import_batches for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin kelola" on public.subscriptions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat langganan pelanggannya" on public.subscriptions for select to authenticated
  using (exists (select 1 from public.field_sales fs
                  where fs.fab_no = subscriptions.fab_no and fs.sales_id = auth.uid()));
create policy "admin kelola" on public.monthly_billings for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat tagihan pelanggannya" on public.monthly_billings for select to authenticated
  using (exists (select 1 from public.field_sales fs
                  where fs.fab_no = monthly_billings.fab_no and fs.sales_id = auth.uid()));

-- Pelanggan (penjualan): admin semua; sales lihat & ubah miliknya (dibatasi trigger 24 jam).
-- Input penjualan baru lewat fungsi sell_device.
create policy "admin kelola" on public.field_sales for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat pelanggannya" on public.field_sales for select to authenticated
  using (sales_id = auth.uid());
create policy "sales ubah pelanggannya" on public.field_sales for update to authenticated
  using (sales_id = auth.uid()) with check (sales_id = auth.uid());

-- Tiket: admin semua; sales lihat & buat untuk pelanggannya. Status diubah admin / lewat follow-up.
create policy "admin kelola" on public.tickets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat tiket pelanggannya" on public.tickets for select to authenticated
  using (exists (select 1 from public.field_sales fs
                  where fs.id = tickets.field_sale_id and fs.sales_id = auth.uid()));
create policy "sales buat tiket pelanggannya" on public.tickets for insert to authenticated
  with check (
    created_by = auth.uid() and status = 'baru'
    and exists (select 1 from public.field_sales fs
                 where fs.id = tickets.field_sale_id and fs.sales_id = auth.uid())
  );

-- Penarikan: admin semua; sales lihat yang ditugaskan atau milik pelanggannya
create policy "admin kelola" on public.device_pickups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat penarikan" on public.device_pickups for select to authenticated
  using (
    assigned_to = auth.uid()
    or exists (select 1 from public.field_sales fs
                where fs.id = device_pickups.field_sale_id and fs.sales_id = auth.uid())
  );

-- Follow-up: admin semua; sales lihat tugasnya & buat follow-up manual untuk pelanggannya.
-- Hasil follow-up dicatat lewat fungsi record_followup.
create policy "admin kelola" on public.followups for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat tugasnya" on public.followups for select to authenticated
  using (assigned_to = auth.uid());
create policy "sales buat follow-up" on public.followups for insert to authenticated
  with check (
    assigned_to = auth.uid() and created_by = auth.uid() and status = 'terjadwal'
    and exists (select 1 from public.field_sales fs
                 where fs.id = followups.field_sale_id and fs.sales_id = auth.uid())
  );

-- Rekonsiliasi: admin; sales lihat masalah pelanggannya
create policy "admin kelola" on public.recon_issues for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "sales lihat masalah pelanggannya" on public.recon_issues for select to authenticated
  using (exists (select 1 from public.field_sales fs
                  where fs.id = recon_issues.field_sale_id and fs.sales_id = auth.uid()));


-- =====================================================================
-- 12. HAK AKSES API
-- =====================================================================

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Tamu (belum login) tidak boleh apa-apa
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;


-- =====================================================================
-- 13. STORAGE FOTO (bucket privat)
--     Path file wajib diawali id user: <user_id>/<nama-file>.jpg
-- =====================================================================

insert into storage.buckets (id, name, public)
values ('field-photos', 'field-photos', false)
on conflict (id) do nothing;

create policy "upload foto ke folder sendiri" on storage.objects for insert to authenticated
  with check (bucket_id = 'field-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "lihat foto sendiri atau admin" on storage.objects for select to authenticated
  using (bucket_id = 'field-photos'
         and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

create policy "admin hapus foto" on storage.objects for delete to authenticated
  using (bucket_id = 'field-photos' and public.is_admin());


-- =====================================================================
-- 14. DATA AWAL
-- =====================================================================

insert into public.app_settings (key, value, description) values
  ('gps_max_accuracy_m',   '50', 'Batas akurasi GPS (meter) saat input penjualan'),
  ('unmatched_alert_days', '7',  'Hari sebelum penjualan yang belum muncul di laporan ditandai'),
  ('stale_device_days',    '7',  'Hari sebelum modem yang dibawa sales tanpa terjual ditandai'),
  ('pickup_after_days',    '30', 'Hari setelah suspend sebelum modem sewa masuk daftar ditarik');

insert into public.areas (name) values
  ('Kota Banda Aceh'),
  ('Kabupaten Bireuen');

insert into public.asms (asm_code, asm_name, bsm_code, bsm_name) values
  ('7000123', 'KOTA BANDA ACEH - KHALIDI HD', '7000122', 'PT GLOBAL MANDIRI USK');

insert into public.materials (material_code, name) values
  ('100002650', 'CPE ZTE MC8501 (FWA)');

insert into public.plans (name, price_before_tax) values
  ('Rent Air100 Hemat', 115000);


-- =====================================================================
-- 15. CEK HARIAN OTOMATIS (opsional)
--     Aktifkan dulu: Database > Extensions > pg_cron, lalu jalankan:
--
--   select cron.schedule('airtrack-daily-checks', '0 17 * * *', $$select public.daily_checks()$$);
--
--     ('0 17 * * *' = 17:00 UTC = 00:00 WIB)
-- =====================================================================


-- =====================================================================
-- 16. ADMIN PERTAMA
--     a. Authentication > Users > Add user > isi email + password, centang Auto Confirm
--     b. Jalankan (ganti emailnya):
--
--   update public.profiles
--      set role = 'admin', full_name = 'Nama Admin', must_change_password = false
--    where id = (select id from auth.users where email = 'admin@contoh.com');
-- =====================================================================
