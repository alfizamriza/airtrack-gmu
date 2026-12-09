"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { formatDateTime, todayWib } from "@/lib/format"
import {
  cancelPickupSchema,
  createPickupSchema,
  reopenPickupSchema,
  schedulePickupSchema,
  type CancelPickupInput,
  type CreatePickupInput,
  type ReopenPickupInput,
  type SchedulePickupInput,
} from "@/lib/validations/pickup"

function refresh() {
  revalidatePath("/admin/penarikan")
  revalidatePath("/admin/dashboard")
}

// Penarikan manual dari detail pelanggan. Tanpa follow-up tawar perpanjangan:
// admin sudah memutuskan modem harus diambil.
export async function createPickup(input: CreatePickupInput): Promise<ActionResult<{ id: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = createPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { field_sale_id, reason } = parsed.data
    const supabase = await createClient()

    const { data: sale } = await supabase
      .from("field_sales")
      .select("id, sale_status, device_id, device:devices!field_sales_device_id_fkey(status)")
      .eq("id", field_sale_id)
      .maybeSingle()
    if (!sale || sale.sale_status !== "aktif") {
      return { ok: false, message: "Penjualan tidak aktif. Muat ulang halaman." }
    }
    if (!sale.device || !["terjual", "aktif"].includes(sale.device.status)) {
      return { ok: false, message: "Modem pelanggan tidak berstatus Terjual atau Aktif. Muat ulang halaman." }
    }

    const { data, error } = await supabase
      .from("device_pickups")
      .insert({
        field_sale_id: sale.id,
        device_id: sale.device_id,
        reason,
        // Jejak pembuat tanpa kolom baru: catatan admin berikutnya disambung di belakangnya
        note: `Dibuat manual oleh ${me.full_name}, ${formatDateTime(new Date())}`,
      })
      .select("id")
      .single()
    if (error) {
      // Index unik pickups_one_active_per_device
      if (error.code === "23505") return { ok: false, message: "Modem ini sudah punya penarikan aktif." }
      return { ok: false, message: "Penarikan gagal dibuat. Coba lagi." }
    }
    refresh()
    revalidatePath(`/admin/pelanggan/${sale.id}`)
    return { ok: true, message: "Penarikan dibuat. Jadwalkan petugas di menu Penarikan.", data: { id: data.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-50: jadwalkan / ubah jadwal dan petugas (sales aktif mana pun)
export async function schedulePickup(input: SchedulePickupInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = schedulePickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, assigned_to, scheduled_at, note } = parsed.data
    const supabase = await createClient()
    if (scheduled_at < todayWib()) {
      return { ok: false, fieldErrors: { scheduled_at: ["Tanggal tidak boleh sebelum hari ini."] } }
    }

    const { data: petugas } = await supabase
      .from("profiles")
      .select("full_name, role, is_active")
      .eq("id", assigned_to)
      .maybeSingle()
    if (!petugas || petugas.role !== "sales" || !petugas.is_active) {
      return { ok: false, fieldErrors: { assigned_to: ["Pilih akun sales yang aktif."] } }
    }

    const patch: { status: "dijadwalkan"; assigned_to: string; scheduled_at: string; note?: string } = {
      status: "dijadwalkan",
      assigned_to,
      scheduled_at,
    }
    if (note) {
      // Disambung, bukan ditimpa: jejak "Dibuat manual oleh ..." dan catatan sebelumnya tetap ada
      const { data: cur } = await supabase.from("device_pickups").select("note").eq("id", id).maybeSingle()
      if (!cur?.note?.split(" · ").includes(note)) patch.note = [cur?.note, note].filter(Boolean).join(" · ")
    }
    const { data, error } = await supabase
      .from("device_pickups")
      .update(patch)
      .eq("id", id)
      .in("status", ["perlu_ditarik", "dijadwalkan"])
      .select("id")
    if (error) return { ok: false, message: "Jadwal gagal disimpan. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Penarikan sudah tidak aktif. Muat ulang halaman." }

    refresh()
    return { ok: true, message: `Dijadwalkan untuk ${petugas.full_name}.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Batalkan penarikan aktif (contoh: pelanggan sudah bayar). Tugas tawar perpanjangan ikut ditutup.
export async function cancelPickup(input: CancelPickupInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = cancelPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, note } = parsed.data
    const supabase = await createClient()

    const { data: cur } = await supabase.from("device_pickups").select("note").eq("id", id).maybeSingle()
    const { data, error } = await supabase
      .from("device_pickups")
      .update({ status: "batal", note: [cur?.note, `Dibatalkan admin: ${note}`].filter(Boolean).join(" · ") })
      .eq("id", id)
      .in("status", ["perlu_ditarik", "dijadwalkan"])
      .select("id")
    if (error) return { ok: false, message: "Penarikan gagal dibatalkan. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Penarikan sudah tidak aktif. Muat ulang halaman." }

    await supabase
      .from("followups")
      .update({ status: "selesai", notes: "Penarikan dibatalkan admin", done_at: new Date().toISOString() })
      .eq("pickup_id", id)
      .eq("status", "terjadwal")

    refresh()
    return { ok: true, message: "Penarikan dibatalkan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Buka lagi penarikan gagal / batal: kembali perlu_ditarik, masa tunggu dihapus
export async function reopenPickup(input: ReopenPickupInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = reopenPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()

    const { data: p } = await supabase
      .from("device_pickups")
      .select("id, device_id, status")
      .eq("id", parsed.data.id)
      .maybeSingle()
    if (!p || (p.status !== "gagal" && p.status !== "batal")) {
      return { ok: false, message: "Penarikan ini tidak bisa dibuka lagi. Muat ulang halaman." }
    }
    // Satu modem hanya boleh punya satu penarikan aktif
    const { count } = await supabase
      .from("device_pickups")
      .select("id", { count: "exact", head: true })
      .eq("device_id", p.device_id)
      .in("status", ["perlu_ditarik", "dijadwalkan"])
    if (count) return { ok: false, message: "Modem ini sudah punya penarikan aktif lain." }

    const { data, error } = await supabase
      .from("device_pickups")
      .update({ status: "perlu_ditarik", hold_until: null, scheduled_at: null })
      .eq("id", p.id)
      .eq("status", p.status)
      .select("id")
    if (error) return { ok: false, message: "Penarikan gagal dibuka lagi. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Status penarikan sudah berubah. Muat ulang halaman." }

    refresh()
    return { ok: true, message: "Penarikan dibuka lagi. Jadwalkan petugas." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
