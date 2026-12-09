"use server"

import { revalidatePath } from "next/cache"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { salesTicketSchema, type CreateTicketInput } from "@/lib/validations/ticket"

// F-41: sales membuat tiket untuk pelanggannya (RLS "sales buat tiket pelanggannya")
export async function createTicket(input: CreateTicketInput): Promise<ActionResult<{ fieldSaleId: number }>> {
  try {
    const me = await requireProfile("sales")
    const parsed = salesTicketSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const photos = [v.photo_path, v.cpe_light_photo_path, v.speedtest_photo_path, v.webgui_photo_path]
    if (photos.some((p) => p && !p.startsWith(`${me.id}/`))) {
      return { ok: false, message: "Foto tidak valid. Ambil ulang foto." }
    }
    const supabase = await createClient()

    const { data: sale } = await supabase
      .from("field_sales")
      .select("id, device_id, sale_status")
      .eq("id", v.field_sale_id)
      .eq("sales_id", me.id)
      .maybeSingle()
    if (!sale || sale.sale_status !== "aktif") {
      return { ok: false, fieldErrors: { field_sale_id: ["Pelanggan tidak ditemukan. Pilih lagi."] } }
    }

    const { error } = await supabase.from("tickets").insert({
      field_sale_id: sale.id,
      device_id: sale.device_id,
      created_by: me.id,
      category: v.category,
      description: v.description,
      photo_path: v.photo_path || null,
      cpe_lights: v.cpe_lights,
      cpe_light_other: v.cpe_light_other || null,
      cpe_light_photo_path: v.cpe_light_photo_path || null,
      speedtest_note: v.speedtest_note || null,
      speedtest_download_mbps: v.speedtest_download_mbps,
      speedtest_upload_mbps: v.speedtest_upload_mbps,
      speedtest_ping_ms: v.speedtest_ping_ms,
      speedtest_photo_path: v.speedtest_photo_path || null,
      webgui_note: v.webgui_note || null,
      webgui_photo_path: v.webgui_photo_path || null,
    })
    if (error) return { ok: false, message: "Keluhan gagal dikirim. Coba lagi; foto tidak perlu diambil ulang." }

    revalidatePath(`/sales/pelanggan/${sale.id}`)
    revalidatePath("/admin/keluhan")
    return { ok: true, message: "Keluhan dikirim ke admin.", data: { fieldSaleId: sale.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}
