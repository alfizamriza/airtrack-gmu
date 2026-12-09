-- =====================================================================
-- AirTrack GMU — Perbaikan city_area_map
--
-- Gejala: Master gagal dimuat, log server
--   [master] cityMaps gagal dimuat: "42703" "column city_area_map.id does not exist"
-- Sebab: tabel city_area_map sudah ada sebelum migrasi 20261216 dijalankan,
-- dengan struktur lain, sehingga "create table if not exists" dilewati.
--
-- Migrasi ini melengkapi tabel yang ada sampai sama dengan 20261216 bagian 4,
-- tanpa menghapus data. Aman dijalankan ulang. Jalankan sebelum 20261217.
-- Syarat: kolom city_name (teks) dan area_id (angka) sudah ada. Kalau tidak,
-- migrasi berhenti dengan pesan, dan tidak ada yang berubah.
-- =====================================================================

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'city_area_map' and column_name = 'city_name')
  or not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'city_area_map' and column_name = 'area_id') then
    raise exception 'city_area_map tidak punya kolom city_name dan area_id. Kirim hasil query cek di bawah ke developer.';
  end if;
end;
$$;

alter table public.city_area_map add column if not exists id bigint generated always as identity;
alter table public.city_area_map add column if not exists created_at timestamptz not null default now();
alter table public.city_area_map add column if not exists updated_at timestamptz not null default now();

create unique index if not exists city_area_map_id_key on public.city_area_map (id);
create unique index if not exists city_area_map_city_key on public.city_area_map (lower(btrim(city_name)));

-- Relasi ke areas (dipakai select area:areas(name) di Master)
do $$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.city_area_map'::regclass and contype = 'f' and confrelid = 'public.areas'::regclass
  ) then
    alter table public.city_area_map
      add constraint city_area_map_area_id_fkey foreign key (area_id) references public.areas (id) on delete cascade;
  end if;
end;
$$;

drop trigger if exists city_area_map_updated_at on public.city_area_map;
create trigger city_area_map_updated_at before update on public.city_area_map
  for each row execute function public.set_updated_at();

alter table public.city_area_map enable row level security;
drop policy if exists "admin kelola" on public.city_area_map;
create policy "admin kelola" on public.city_area_map for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

revoke all on public.city_area_map from anon, public;
grant select, insert, update, delete on public.city_area_map to authenticated;

-- Isi awal (yang sudah ada dilewati)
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

-- PostgREST memuat ulang skema supaya kolom baru langsung terbaca
notify pgrst, 'reload schema';

commit;


-- =====================================================================
-- CEK (jalankan setelah commit)
-- =====================================================================
-- 1. Struktur tabel: harus ada id, city_name, area_id, created_at, updated_at
select column_name, data_type, is_nullable
  from information_schema.columns
 where table_schema = 'public' and table_name = 'city_area_map'
 order by ordinal_position;

-- 2. Hasil yang benar: hanya satu baris, performance_report_shared(text).
select p.oid::regprocedure as fungsi_yang_bisa_dieksekusi_anon
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and has_function_privilege('anon', p.oid, 'execute')
 order by 1;
