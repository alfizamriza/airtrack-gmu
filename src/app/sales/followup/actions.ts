"use server"

import { revalidatePath } from "next/cache"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import {
  contactSchema,
  recordFollowupSchema,
  type ContactInput,
  type RecordFollowupInput,
} from "@/lib/validations/followup"
import {
  confirmPickupSchema,
  failPickupSchema,
  type ConfirmPickupInput,
  type FailPickupInput,
} from "@/lib/validations/pickup"

function rpcMessage(raw: string): string {
  if (/sudah dicatat/.test(raw)) return "Follow-up ini sudah dicatat. Muat ulang halaman."
  if (/bukan tugas Anda|tidak ditemukan/.test(raw)) return "Follow-up tidak ditemukan. Muat ulang halaman."
  if (/sebelum hari ini|mau perpanjang/.test(raw)) return raw
  return "Hasil follow-up gagal disimpan. Coba lagi."
}

function refresh() {
  revalidatePath("/sales/followup")
  revalidatePath("/sales/beranda")
}

// F-38: tombol WA/telepon ditekan, catat waktu kontak
export async function markFollowupContact(input: ContactInput): Promise<ActionResult> {
  try {
    await requireProfile("sales")
    const parsed = contactSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    const { error } = await supabase.rpc("mark_followup_contact", {
      p_followup_id: parsed.data.id,
      p_channel: parsed.data.channel,
    })
    if (error) return { ok: false, message: rpcMessage(error.message) }
    refresh()
    return { ok: true }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-39, F-44, F-51: catat hasil
export async function recordFollowup(input: RecordFollowupInput): Promise<ActionResult> {
  try {
    await requireProfile("sales")
    const parsed = recordFollowupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const supabase = await createClient()
    const { error } = await supabase.rpc("record_followup", {
      p_followup_id: v.id,
      p_result: v.result,
      p_channel: v.channel,
      p_notes: v.notes || undefined,
      p_rating: v.rating ? Number(v.rating) : undefined,
      p_next_date: v.next_date || undefined,
      p_will_renew: v.will_renew,
    })
    if (error) {
      const message = rpcMessage(error.message)
      if (/sebelum hari ini/.test(error.message)) return { ok: false, fieldErrors: { next_date: [message] } }
      return { ok: false, message }
    }
    refresh()
    return {
      ok: true,
      message: v.will_renew
        ? "Dicatat. Penarikan modem dibatalkan."
        : v.result === "tidak_respon" && !v.next_date
          ? "Dicatat. Dijadwalkan ulang besok."
          : v.next_date
            ? "Dicatat. Follow-up berikutnya sudah dijadwalkan."
            : "Hasil follow-up dicatat.",
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

function pickupMessage(raw: string): string {
  if (/berbeda dengan SN pelanggan|tidak ditugaskan|wajib diisi/.test(raw)) return raw + "."
  if (/tidak ditemukan atau sudah selesai/.test(raw))
    return "Penarikan ini sudah selesai atau dibatalkan. Muat ulang halaman."
  return "Penarikan gagal disimpan. Coba lagi."
}

// F-52: petugas sudah menarik modem (SN discan, foto wajib)
export async function confirmPickup(input: ConfirmPickupInput): Promise<ActionResult> {
  try {
    const me = await requireProfile("sales")
    const parsed = confirmPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    if (!v.photo_path.startsWith(`${me.id}/`)) return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }
    const supabase = await createClient()
    const { error } = await supabase.rpc("confirm_pickup", {
      p_pickup_id: v.id,
      p_sn: v.sn,
      p_photo_path: v.photo_path,
      p_lat: v.lat ?? undefined,
      p_lng: v.lng ?? undefined,
    })
    if (error) {
      const message = pickupMessage(error.message)
      if (/berbeda dengan SN/.test(error.message)) return { ok: false, fieldErrors: { sn: [message] } }
      return { ok: false, message }
    }
    refresh()
    return { ok: true, message: "Penarikan dicatat. Bawa modem ke gudang untuk cek fisik." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-53: penarikan gagal (pelanggan tidak ada, menolak, dan sebagainya)
export async function failPickup(input: FailPickupInput): Promise<ActionResult> {
  try {
    await requireProfile("sales")
    const parsed = failPickupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const supabase = await createClient()
    const { error } = await supabase.rpc("fail_pickup", {
      p_pickup_id: parsed.data.id,
      p_reason: parsed.data.reason,
    })
    if (error) return { ok: false, message: pickupMessage(error.message) }
    refresh()
    return { ok: true, message: "Penarikan gagal dicatat. Admin akan menindaklanjuti." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
