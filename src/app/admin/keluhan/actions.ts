"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { DEVICE_STATUS_LABEL, isDeviceStatus } from "@/lib/device-status"
import {
  createTicketSchema,
  swapDeviceSchema,
  ticketConfirmSchema,
  ticketStatusSchema,
  type CreateTicketInput,
  type SwapDeviceInput,
  type TicketConfirmInput,
  type TicketStatusInput,
} from "@/lib/validations/ticket"

// Perubahan status yang boleh dilakukan admin langsung (F-42).
// Selesai hanya lewat konfirmasi pelanggan (aturan bisnis 2).
const ALLOWED: Record<string, string[]> = {
  baru: ["ditangani", "menunggu_konfirmasi"],
  ditangani: ["menunggu_konfirmasi"],
  selesai: ["ditangani"],
}

function refresh(ticketId: number, fieldSaleId?: number) {
  revalidatePath("/admin/keluhan")
  revalidatePath(`/admin/keluhan/${ticketId}`)
  revalidatePath("/admin/dashboard")
  if (fieldSaleId) revalidatePath(`/admin/pelanggan/${fieldSaleId}`)
}

// F-41: admin membuat tiket untuk pelanggan mana pun (tanpa foto)
export async function createTicketAdmin(input: CreateTicketInput): Promise<ActionResult<{ id: number }>> {
  try {
    const me = await assertAdmin()
    const parsed = createTicketSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const supabase = await createClient()
    const { data: sale } = await supabase
      .from("field_sales")
      .select("id, device_id, sale_status")
      .eq("id", v.field_sale_id)
      .maybeSingle()
    if (!sale || sale.sale_status !== "aktif")
      return { ok: false, message: "Penjualan tidak aktif. Muat ulang halaman." }

    const { data, error } = await supabase
      .from("tickets")
      .insert({
        field_sale_id: sale.id,
        device_id: sale.device_id,
        created_by: me.id,
        category: v.category,
        description: v.description,
      })
      .select("id")
      .single()
    if (error) return { ok: false, message: "Keluhan gagal dibuat. Coba lagi." }
    refresh(data.id, sale.id)
    return { ok: true, message: `Keluhan #${data.id} dibuat.`, data: { id: data.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-42, F-43: ubah status. Masuk menunggu_konfirmasi = trigger membuat follow-up untuk sales pemilik.
export async function updateTicketStatus(input: TicketStatusInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = ticketStatusSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, from, to, admin_note } = parsed.data
    if (!ALLOWED[from]?.includes(to)) return { ok: false, message: "Perubahan status ini tidak diizinkan." }
    const supabase = await createClient()

    const patch: { status: typeof to; admin_note?: string } = { status: to }
    if (admin_note) patch.admin_note = admin_note
    const { data, error } = await supabase
      .from("tickets")
      .update(patch)
      .eq("id", id)
      .eq("status", from)
      .select("id, field_sale_id")
    if (error) return { ok: false, message: "Status gagal diubah. Coba lagi." }
    if (!data?.length) return { ok: false, message: "Status tiket sudah berubah. Muat ulang halaman." }

    refresh(id, data[0].field_sale_id)
    return {
      ok: true,
      message:
        to === "menunggu_konfirmasi"
          ? "Menunggu konfirmasi. Sales pemilik pelanggan mendapat tugas follow-up."
          : from === "selesai"
            ? "Tiket dibuka lagi."
            : "Tiket sedang ditangani.",
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-44: admin mencatat konfirmasi pelanggan. Pakai follow-up konfirmasi yang masih terjadwal
// (record_followup mengubah status tiket); kalau tidak ada, ubah status langsung.
export async function confirmTicket(input: TicketConfirmInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = ticketConfirmSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, result, channel, notes } = parsed.data
    const supabase = await createClient()

    const { data: ticket } = await supabase
      .from("tickets")
      .select("id, status, reopen_count, field_sale_id")
      .eq("id", id)
      .maybeSingle()
    if (!ticket) return { ok: false, message: "Tiket tidak ditemukan." }
    if (ticket.status !== "menunggu_konfirmasi") {
      return { ok: false, message: "Tiket tidak sedang menunggu konfirmasi. Muat ulang halaman." }
    }

    const { data: fu } = await supabase
      .from("followups")
      .select("id")
      .eq("ticket_id", id)
      .eq("type", "konfirmasi_perbaikan")
      .eq("status", "terjadwal")
      .order("id", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (fu) {
      const { error } = await supabase.rpc("record_followup", {
        p_followup_id: fu.id,
        p_result: result,
        p_channel: channel,
        p_notes: notes ? `Dicatat admin: ${notes}` : "Dicatat admin",
      })
      if (error) return { ok: false, message: "Konfirmasi gagal disimpan. Coba lagi." }
    } else {
      const { data, error } = await supabase
        .from("tickets")
        .update(
          result === "sudah_bisa"
            ? { status: "selesai" }
            : { status: "ditangani", reopen_count: ticket.reopen_count + 1 }
        )
        .eq("id", id)
        .eq("status", "menunggu_konfirmasi")
        .select("id")
      if (error) return { ok: false, message: "Konfirmasi gagal disimpan. Coba lagi." }
      if (!data?.length) return { ok: false, message: "Status tiket sudah berubah. Muat ulang halaman." }
    }

    refresh(id, ticket.field_sale_id)
    return {
      ok: true,
      message: result === "sudah_bisa" ? "Tiket selesai." : "Tiket kembali ditangani.",
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

function swapMessage(raw: string): string {
  const text = raw.replace(/berstatus (\w+)/g, (m, s: string) =>
    isDeviceStatus(s) ? `berstatus ${DEVICE_STATUS_LABEL[s]}` : m
  )
  if (/Hanya admin/.test(text)) return "Akses ditolak. Hanya admin yang bisa tukar unit."
  if (/tidak ditemukan|berstatus|sama dengan|wajib|tidak cocok|dibatalkan/.test(text)) return `${text}.`
  return "Tukar unit gagal. Coba lagi; foto tidak perlu diambil ulang."
}

// F-45: tukar unit (RPC swap_device). Modem lama jadi retur_pelanggan, modem baru terjual
// ke pelanggan yang sama, tiket menunggu konfirmasi.
export async function swapTicketDevice(input: SwapDeviceInput): Promise<ActionResult> {
  try {
    const me = await assertAdmin()
    const parsed = swapDeviceSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { ticket_id, new_sn, note, photo_path } = parsed.data
    if (!photo_path.startsWith(`${me.id}/`)) return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }
    const supabase = await createClient()

    const { data: ticket } = await supabase
      .from("tickets")
      .select("id, field_sale_id, status")
      .eq("id", ticket_id)
      .maybeSingle()
    if (!ticket) return { ok: false, message: "Tiket tidak ditemukan." }
    if (ticket.status === "selesai") return { ok: false, message: "Tiket sudah selesai. Buka lagi dulu." }

    const { error } = await supabase.rpc("swap_device", {
      p_field_sale_id: ticket.field_sale_id,
      p_new_sn: new_sn,
      p_photo_device_path: photo_path,
      p_note: note,
      p_ticket_id: ticket_id,
    })
    if (error) {
      const message = swapMessage(error.message)
      if (/SN .* (tidak ditemukan|berstatus|sama dengan)/.test(error.message)) {
        return { ok: false, fieldErrors: { new_sn: [message] } }
      }
      return { ok: false, message }
    }

    refresh(ticket_id, ticket.field_sale_id)
    revalidatePath("/admin/modem")
    revalidatePath("/admin/distribusi")
    return { ok: true, message: `Unit ditukar dengan SN ${new_sn}. Menunggu konfirmasi pelanggan.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}
