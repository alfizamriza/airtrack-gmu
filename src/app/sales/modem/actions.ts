"use server"

import { revalidatePath } from "next/cache"
import { assertSales } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import {
  requestIdSchema,
  requestReturnSchema,
  requestTransferSchema,
  respondTransferSchema,
  type RequestReturnInput,
  type RequestTransferInput,
  type RespondTransferInput,
} from "@/lib/validations/distribution"

const PENDING_EXISTS = "Modem ini masih punya permintaan yang menunggu. Batalkan dulu permintaan itu."

function revalidateHolding() {
  revalidatePath("/sales/modem")
  revalidatePath("/sales/beranda")
  revalidatePath("/admin/distribusi")
}

// Error RPC: 23505 dari index device_requests_one_pending (satu permintaan menunggu per modem)
function requestError(error: { code?: string; message: string }, fallback: string): string {
  if (error.code === "23505") return PENDING_EXISTS
  if (/tidak sedang Anda pegang|tidak ditemukan|tidak aktif|sama dengan|Hanya modem/.test(error.message)) {
    return `${error.message}. Muat ulang halaman.`
  }
  return fallback
}

// F-13: ajukan transfer ke sales lain (RPC request_transfer). Status tetap dibawa
// sampai sales tujuan menekan Terima.
export async function requestTransfer(input: RequestTransferInput): Promise<ActionResult> {
  try {
    const me = await assertSales()
    const parsed = requestTransferSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sn, to_user, note } = parsed.data
    if (to_user === me.id) return { ok: false, fieldErrors: { to_user: ["Pilih sales lain, bukan diri sendiri."] } }

    const supabase = await createClient()
    const { error } = await supabase.rpc("request_transfer", {
      p_sn: sn,
      p_to_user: to_user,
      ...(note ? { p_note: note } : {}),
    })
    if (error) return { ok: false, message: requestError(error, "Transfer gagal diajukan. Coba lagi.") }

    revalidateHolding()
    return { ok: true, message: "Transfer diajukan. Modem pindah setelah sales tujuan menekan Terima." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-14: ajukan retur ke gudang (RPC request_return). Selesai saat admin scan SN fisik.
export async function requestReturn(input: RequestReturnInput): Promise<ActionResult> {
  try {
    await assertSales()
    const parsed = requestReturnSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { sn, note } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("request_return", { p_sn: sn, ...(note ? { p_note: note } : {}) })
    if (error) return { ok: false, message: requestError(error, "Retur gagal diajukan. Coba lagi.") }

    revalidateHolding()
    return { ok: true, message: "Retur diajukan. Serahkan modem ke admin gudang untuk discan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// F-13: sales tujuan menerima / menolak transfer (RPC respond_transfer)
export async function respondTransfer(input: RespondTransferInput): Promise<ActionResult> {
  try {
    await assertSales()
    const parsed = respondTransferSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: "Permintaan tidak valid." }
    const { id, accept } = parsed.data

    const supabase = await createClient()
    const { error } = await supabase.rpc("respond_transfer", { p_request_id: id, p_accept: accept })
    if (error) {
      if (/sudah diproses/.test(error.message)) {
        return { ok: false, message: "Transfer ini sudah diproses atau dibatalkan pengirim. Muat ulang halaman." }
      }
      if (/sudah berubah/.test(error.message)) {
        return { ok: false, message: "Modem sudah tidak dipegang pengirim. Tolak transfer ini." }
      }
      return { ok: false, message: "Transfer gagal diproses. Coba lagi." }
    }

    revalidateHolding()
    return { ok: true, message: accept ? "Transfer diterima. Modem sekarang Anda pegang." : "Transfer ditolak." }
  } catch (e) {
    return fromUnknownError(e)
  }
}

// Pengaju membatalkan transfer / retur yang masih menunggu (RPC cancel_request)
export async function cancelRequest(input: { id: number }): Promise<ActionResult> {
  try {
    await assertSales()
    const parsed = requestIdSchema.safeParse(input)
    if (!parsed.success) return { ok: false, message: "Permintaan tidak valid." }

    const supabase = await createClient()
    const { error } = await supabase.rpc("cancel_request", { p_request_id: parsed.data.id })
    if (error) {
      if (/sudah diproses/.test(error.message)) {
        return { ok: false, message: "Permintaan ini sudah diproses. Muat ulang halaman." }
      }
      return { ok: false, message: "Permintaan gagal dibatalkan. Coba lagi." }
    }

    revalidateHolding()
    return { ok: true, message: "Permintaan dibatalkan." }
  } catch (e) {
    return fromUnknownError(e)
  }
}
