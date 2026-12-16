-- =====================================================================
-- AirTrack GMU — Pengecualian rekonsiliasi tertutup otomatis saat impor
--
-- reconcile_import(bigint, boolean) sama dengan versi 20261216000000, ditambah:
--  * SN yang dulu "SN asing" dan sekarang ada di data stok: pengecualian
--    sn_asing yang masih terbuka untuk FAB itu ditutup.
--  * SN yang dulu "belum diinput" dan sekarang punya penjualan aktif dari
--    sales: pengecualian belum_diinput yang masih terbuka untuk FAB itu ditutup.
--  * Hasil jsonb ditambah 'closed': jumlah pengecualian yang ditutup.
-- Catatan penyelesaian diisi "Tertutup otomatis saat impor: ...".
-- Tidak ada perubahan tabel.
-- =====================================================================

begin;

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
    'closed',             v_closed,
    'unmapped_cities', coalesce((
      select jsonb_agg(jsonb_build_object('city', k, 'count', v::int) order by v::int desc, k)
        from jsonb_each_text(v_unmapped) as e(k, v)), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.reconcile_import(bigint, boolean) from public, anon;
grant execute on function public.reconcile_import(bigint, boolean) to authenticated;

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
