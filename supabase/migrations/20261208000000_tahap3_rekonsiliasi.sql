-- =====================================================================
-- AirTrack GMU — Migrasi Tahap 3: rekonsiliasi
--
-- Jalankan manual sekali di Supabase Dashboard > SQL Editor.
-- Aman dijalankan ulang (revoke idempoten, drop function if exists).
-- Setelah itu generate ulang src/types/database.ts.
--
-- Isi:
--   1. Tutup celah: log_movement dan add_recon_issue tidak bisa dipanggil
--      langsung lewat RPC. Keduanya security definer tanpa cek peran, dan
--      sebelumnya ikut "grant execute on all functions ... to authenticated".
--      Fungsi lain yang memanggilnya tetap jalan (security definer, berjalan
--      sebagai pemilik fungsi).
--   2. Fungsi resolve_recon_issue: admin menyelesaikan pengecualian dengan
--      catatan, dan opsional menerapkan perbaikan (F-30).
-- =====================================================================

begin;

-- 1. Fungsi internal: hanya dipanggil dari fungsi lain ------------------
revoke execute on function public.log_movement(
  bigint, public.movement_type, public.device_status, public.device_status,
  uuid, uuid, text, double precision, double precision
) from public, anon, authenticated;

revoke execute on function public.add_recon_issue(
  public.recon_type, text, bigint, text, text
) from public, anon, authenticated;


-- 2. Selesaikan pengecualian rekonsiliasi --------------------------------
-- p_apply = true:
--   sales_beda  -> penjualan jadi cocok; modem terjual jadi aktif (+ riwayat)
--   jenis_beda  -> ownership_type mengikuti CPE Status laporan terbaru
--                  (mengandung "rent" = sewa, selain itu beli)
--   jenis lain  -> ditolak (cukup catatan)
drop function if exists public.resolve_recon_issue(bigint, text, boolean);
create function public.resolve_recon_issue(p_issue_id bigint, p_note text, p_apply boolean default false)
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

revoke execute on function public.resolve_recon_issue(bigint, text, boolean) from public, anon;
grant execute on function public.resolve_recon_issue(bigint, text, boolean) to authenticated;

commit;

-- Cek hasil (opsional). Baris authenticated untuk log_movement/add_recon_issue harus false:
--   select p.proname, has_function_privilege('authenticated', p.oid, 'execute') as authenticated_boleh
--     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public' and p.proname in ('log_movement', 'add_recon_issue', 'resolve_recon_issue');
