"use server"

import { randomUUID } from "node:crypto"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { createAdminClient } from "@/lib/supabase/admin"
import { customerPhotoFolder, findCustomerBySn } from "@/lib/customer-report"
import { TICKET_CATEGORY_LABEL, TICKET_STATUS_LABEL } from "@/lib/customer"
import { PHOTO_BUCKET } from "@/lib/photo-bucket"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { customerLookupSchema, customerTicketSchema, type CustomerTicketInput } from "@/lib/validations/ticket"

// Batas laporan per pelanggan dalam 24 jam (mencegah spam dari halaman publik)
const DAILY_LIMIT = 3
const NOT_CUSTOMER = "not_customer"

export type LookupResult =
  | { found: false }
  | {
      found: true
      fieldSaleId: number
      maskedName: string
      areaName: string | null
      openTickets: { category: string; status: string }[]
    }

// Langkah 1: cek SN modem milik pelanggan aktif GMU
export async function lookupCustomer(input: { sn: string }): Promise<ActionResult<LookupResult>> {
  try {
    const parsed = customerLookupSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const customer = await findCustomerBySn(parsed.data.sn)
    if (!customer) return { ok: true, data: { found: false } }

    const { data: open } = await createAdminClient()
      .from("tickets")
      .select("category, status")
      .eq("field_sale_id", customer.fieldSaleId)
      .neq("status", "selesai")
    return {
      ok: true,
      data: {
        found: true,
        fieldSaleId: customer.fieldSaleId,
        maskedName: customer.maskedName,
        areaName: customer.areaName,
        openTickets: (open ?? []).map((t) => ({
          category: TICKET_CATEGORY_LABEL[t.category],
          status: TICKET_STATUS_LABEL[t.status],
        })),
      },
    }
  } catch (e) {
    return fromUnknownError(e)
  }
}

const uploadSchema = z.object({
  sn: customerLookupSchema.shape.sn,
  prefix: z.enum(["keluhan", "lampu", "speedtest", "webgui"]),
})

// Foto pelanggan: server membuat URL unggah sekali pakai ke folder pelanggan itu,
// browser mengunggah langsung ke storage tanpa login.
export async function requestPhotoUpload(input: {
  sn: string
  prefix: string
}): Promise<ActionResult<{ path: string; token: string }>> {
  try {
    const parsed = uploadSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: "Foto tidak valid." }
    const customer = await findCustomerBySn(parsed.data.sn)
    if (!customer) return { ok: false, message: NOT_CUSTOMER }
    const path = `${customerPhotoFolder(customer.fieldSaleId)}/${parsed.data.prefix}-${randomUUID()}.jpg`
    const { data, error } = await createAdminClient().storage.from(PHOTO_BUCKET).createSignedUploadUrl(path)
    if (error || !data) return { ok: false, message: "Foto gagal disiapkan. Coba lagi." }
    return { ok: true, data: { path: data.path, token: data.token } }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Langkah 2: kirim keluhan. SN diperiksa ulang; foto harus dari folder pelanggan itu.
export async function submitCustomerTicket(input: CustomerTicketInput): Promise<ActionResult<{ id: number }>> {
  try {
    const parsed = customerTicketSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const v = parsed.data
    const customer = await findCustomerBySn(v.sn)
    if (!customer) return { ok: false, message: NOT_CUSTOMER }

    const folder = `${customerPhotoFolder(customer.fieldSaleId)}/`
    const photos = [v.photo_path, v.cpe_light_photo_path, v.speedtest_photo_path, v.webgui_photo_path]
    if (photos.some((p) => p && !p.startsWith(folder))) {
      return { ok: false, message: "Foto tidak valid. Pilih ulang foto." }
    }

    const admin = createAdminClient()
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const { count } = await admin
      .from("tickets")
      .select("id", { count: "exact", head: true })
      .eq("field_sale_id", customer.fieldSaleId)
      .eq("reported_by_customer", true)
      .gte("created_at", since)
    if ((count ?? 0) >= DAILY_LIMIT) {
      return { ok: false, message: "Anda sudah mengirim beberapa laporan hari ini. Tim kami sedang memprosesnya." }
    }

    const { data, error } = await admin
      .from("tickets")
      .insert({
        field_sale_id: customer.fieldSaleId,
        device_id: customer.deviceId,
        created_by: null,
        reported_by_customer: true,
        reporter_name: v.reporter_name,
        reporter_phone: v.reporter_phone,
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
      .select("id")
      .single()
    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          fieldErrors: { category: ["Keluhan jenis ini sudah dilaporkan dan sedang ditangani."] },
        }
      }
      return { ok: false, message: "Keluhan gagal dikirim. Coba lagi; foto tidak perlu dipilih ulang." }
    }

    revalidatePath("/admin/keluhan")
    revalidatePath(`/sales/pelanggan/${customer.fieldSaleId}`)
    return { ok: true, message: `Keluhan terkirim. Nomor laporan #${data.id}.`, data: { id: data.id } }
  } catch (e) {
    return fromUnknownError(e)
  }
}
