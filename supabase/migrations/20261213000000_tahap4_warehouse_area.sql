-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 4: area gudang (stok per area di dashboard)
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor, setelah
-- migrasi 20261212000000_tahap4_stock_snapshots.sql.
-- Aman dijalankan ulang (on conflict do nothing).
-- Tidak mengubah skema; hanya menambah satu baris app_settings.
-- Tipe tidak perlu di-generate ulang.
--
-- warehouse_area_id = id area tempat gudang. Stok berstatus gudang dihitung di
-- area ini pada tabel "Stok per area". Bisa diubah di Master > Pengaturan kalau
-- gudang pindah. Nilai awal: area yang namanya mengandung "Banda Aceh".
-- =====================================================================

begin;

insert into public.app_settings (key, value, description)
select 'warehouse_area_id',
       a.id::text,
       'Area tempat gudang modem (stok gudang dihitung di area ini)'
  from public.areas a
 where a.name ilike '%banda aceh%'
 order by a.sort_order, a.id
 limit 1
on conflict (key) do nothing;

do $do$
begin
  if not exists (select 1 from public.app_settings where key = 'warehouse_area_id') then
    raise notice 'Area Banda Aceh tidak ditemukan. warehouse_area_id belum dibuat; stok gudang tampil di baris "Gudang (area belum diatur)".';
  end if;
end
$do$;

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

-- 2. Setting area gudang: satu baris, value = id area Banda Aceh
--   select s.key, s.value, a.name from public.app_settings s
--     left join public.areas a on a.id::text = s.value
--    where s.key = 'warehouse_area_id';
