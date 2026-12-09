"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { reassignSchema, type ReassignInput } from "@/lib/validations/customer"

// F-57: pindah pelanggan. Trigger field_sales_reassign mencatat riwayat modem
// dan memindahkan follow-up terjadwal ke sales baru.
export async function reassignCustomer(input: ReassignInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = reassignSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, sales_id } = parsed.data
    const supabase = await createClient()

    const { data: target } = await supabase
      .from("profiles")
      .select("full_name, role, is_active")
      .eq("id", sales_id)
      .maybeSingle()
    if (!target || target.role !== "sales" || !target.is_active) {
      return { ok: false, fieldErrors: { sales_id: ["Pilih akun sales yang aktif."] } }
    }

    const { data, error } = await supabase
      .from("field_sales")
      .update({ sales_id })
      .eq("id", id)
      .eq("sale_status", "aktif")
      // sales_id <> x bernilai NULL untuk pelanggan lama tanpa sales, jadi NULL ditangkap terpisah.
      // sales_id sudah divalidasi sebagai UUID, aman dipakai di .or()
      .or(`sales_id.is.null,sales_id.neq.${sales_id}`)
      .select("id")
    if (error) return { ok: false, message: "Pelanggan gagal dipindahkan. Coba lagi." }
    if (!data?.length) {
      return { ok: false, message: "Pelanggan tidak aktif atau sudah dipegang sales itu. Muat ulang halaman." }
    }

    revalidatePath(`/admin/pelanggan/${id}`)
    revalidatePath("/admin/pelanggan")
    revalidatePath("/admin/peta")
    return { ok: true, message: `Pelanggan dipindahkan ke ${target.full_name}.` }
  } catch (e) {
    return fromUnknownError(e)
  }
}
