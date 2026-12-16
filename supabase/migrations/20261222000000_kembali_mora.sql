-- =====================================================================
-- AirTrack GMU — Modem dikembalikan ke kantor MyRepublic (Mora) Banda Aceh
--
-- Keputusan pemilik proyek (16/12/2026):
--   * Modem yang sudah ditarik (Retur pelanggan) atau Rusak dicatat admin
--     "Dikembalikan ke Mora", tanpa cek fisik. Status akhir: keluar dari stok GMU.
--   * Serah terima banyak modem sekaligus: tanggal, nama penerima di Mora,
--     catatan, foto tanda terima (opsional).
--
-- Isi:
--   1. Nilai enum baru: device_status 'dikembalikan_mora', movement_type 'kembali_mora'
--      (di luar transaksi, supaya bisa langsung dipakai fungsi di bawah)
--   2. Tabel mora_returns (satu serah terima) dan mora_return_items (modemnya)
--   3. return_to_mora(sns, tanggal, penerima, catatan, foto) -> id serah terima
--      Per modem: penjualan aktif ditutup (dibatalkan), follow-up terjadwal ditutup,
--      penarikan aktif dan permintaan transfer/retur yang menunggu dibatalkan,
--      status jadi dikembalikan_mora tanpa pemegang, riwayat 'kembali_mora'.
--      Satu SN gagal = tidak ada yang tersimpan.
-- =====================================================================

-- 1. Enum (tidak boleh di dalam begin/commit bersama pemakaian nilai barunya)
alter type public.device_status add value if not exists 'dikembalikan_mora';
alter type public.movement_type add value if not exists 'kembali_mora';

begin;

-- 2. Tabel ------------------------------------------------------------------
create table if not exists public.mora_returns (
  id             bigint generated always as identity primary key,
  returned_on    date not null,
  receiver_name  text not null check (char_length(btrim(receiver_name)) between 2 and 100),
  note           text check (note is null or char_length(note) <= 300),
  photo_path     text,
  device_count   integer not null default 0,
  created_by     uuid references public.profiles (id),
  created_at     timestamptz not null default now()
);

create table if not exists public.mora_return_items (
  return_id    bigint not null references public.mora_returns (id) on delete cascade,
  device_id    bigint not null references public.devices (id),
  from_status  public.device_status not null,
  primary key (return_id, device_id)
);
create index if not exists mora_return_items_device_idx on public.mora_return_items (device_id);
create index if not exists mora_returns_returned_on_idx on public.mora_returns (returned_on desc);

alter table public.mora_returns enable row level security;
alter table public.mora_return_items enable row level security;

drop policy if exists "admin lihat" on public.mora_returns;
create policy "admin lihat" on public.mora_returns for select to authenticated using (public.is_admin());
drop policy if exists "admin lihat" on public.mora_return_items;
create policy "admin lihat" on public.mora_return_items for select to authenticated using (public.is_admin());

-- Tulis hanya lewat return_to_mora (security definer)
revoke all on public.mora_returns from anon, public, authenticated;
revoke all on public.mora_return_items from anon, public, authenticated;
grant select on public.mora_returns to authenticated;
grant select on public.mora_return_items to authenticated;

-- 3. return_to_mora ---------------------------------------------------------
create or replace function public.return_to_mora(
  p_sns          text[],
  p_returned_on  date,
  p_receiver     text,
  p_note         text default null,
  p_photo_path   text default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today    date := (now() at time zone 'Asia/Jakarta')::date;
  v_receiver text := btrim(coalesce(p_receiver, ''));
  v_note     text := nullif(btrim(coalesce(p_note, '')), '');
  v_id       bigint;
  v_sn       text;
  v_dev      public.devices;
  v_n        int := 0;
begin
  if not public.is_admin() then raise exception 'Hanya admin'; end if;
  if char_length(v_receiver) < 2 then raise exception 'Nama penerima di Mora wajib diisi'; end if;
  if p_returned_on is null then raise exception 'Tanggal pengembalian wajib diisi'; end if;
  if p_returned_on > v_today then raise exception 'Tanggal pengembalian tidak boleh di masa depan'; end if;
  if coalesce(array_length(p_sns, 1), 0) = 0 then raise exception 'Scan minimal satu SN'; end if;
  if array_length(p_sns, 1) > 500 then raise exception 'Maksimal 500 SN sekali serah terima'; end if;

  insert into public.mora_returns (returned_on, receiver_name, note, photo_path, created_by)
  values (p_returned_on, v_receiver, v_note, nullif(btrim(coalesce(p_photo_path, '')), ''), auth.uid())
  returning id into v_id;

  foreach v_sn in array p_sns loop
    select * into v_dev from public.devices where serial_number = public.normalize_sn(v_sn) for update;
    if not found then raise exception 'SN % tidak ditemukan', v_sn; end if;
    if v_dev.status not in ('retur_pelanggan', 'rusak') then
      raise exception 'SN % berstatus %, bukan Retur pelanggan atau Rusak', v_dev.serial_number, v_dev.status;
    end if;

    -- Pelanggan modem ini selesai: follow-up terjadwal ditutup, penjualan dibatalkan
    update public.followups
       set status = 'selesai', notes = coalesce(notes, 'Modem dikembalikan ke Mora'), done_at = now()
     where status = 'terjadwal'
       and field_sale_id in (select id from public.field_sales where device_id = v_dev.id and sale_status = 'aktif');
    update public.field_sales
       set sale_status = 'dibatalkan', cancel_reason = coalesce(cancel_reason, 'Modem dikembalikan ke Mora')
     where device_id = v_dev.id and sale_status = 'aktif';

    update public.device_pickups
       set status = 'batal',
           note = concat_ws(' · ', nullif(note, ''), 'Dibatalkan: modem dikembalikan ke Mora')
     where device_id = v_dev.id and status in ('perlu_ditarik', 'dijadwalkan');
    update public.device_requests
       set status = 'batal', responded_at = now(), responded_by = auth.uid()
     where device_id = v_dev.id and status = 'menunggu';

    insert into public.mora_return_items (return_id, device_id, from_status)
    values (v_id, v_dev.id, v_dev.status);

    update public.devices set status = 'dikembalikan_mora', holder_id = null where id = v_dev.id;
    perform public.log_movement(v_dev.id, 'kembali_mora', v_dev.status, 'dikembalikan_mora', v_dev.holder_id, null,
      format('Dikembalikan ke Mora %s, diterima %s (serah terima #%s)%s',
             to_char(p_returned_on, 'DD/MM/YYYY'), v_receiver, v_id,
             case when v_note is null then '' else ': ' || v_note end));
    v_n := v_n + 1;
  end loop;

  update public.mora_returns set device_count = v_n where id = v_id;
  return v_id;
end;
$$;

revoke execute on function public.return_to_mora(text[], date, text, text, text) from public, anon;
grant execute on function public.return_to_mora(text[], date, text, text, text) to authenticated;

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
