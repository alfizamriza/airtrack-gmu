"use server"

import { revalidatePath } from "next/cache"
import { assertAdmin } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { fromUnknownError, fromZodError, type ActionResult } from "@/lib/action-result"
import { reviewAgentRecruitSchema, type ReviewAgentRecruitInput } from "@/lib/validations/agent"

const DONE: Record<ReviewAgentRecruitInput["status"], string> = {
  terverifikasi: "Agen terverifikasi. Dihitung sebagai AGEN pada tanggal hari ini.",
  ditolak: "Calon agen ditolak.",
  calon: "Dikembalikan ke menunggu verifikasi.",
}

// Admin memverifikasi / menolak calon agen, atau mengembalikannya ke calon.
// verified_at dan verified_by diisi trigger guard_agent_recruit.
export async function reviewAgentRecruit(input: ReviewAgentRecruitInput): Promise<ActionResult> {
  try {
    await assertAdmin()
    const parsed = reviewAgentRecruitSchema.safeParse(input)
    if (!parsed.success) return fromZodError(parsed.error)
    const { id, status } = parsed.data
    const supabase = await createClient()

    const { data, error } = await supabase
      .from("agent_recruits")
      .update({ status })
      .eq("id", id)
      .neq("status", status)
      .select("id")
      .maybeSingle()
    if (error) {
      // Index unik agent_recruits_phone_active: nomor yang sama sudah aktif di data lain
      if (error.code === "23505") {
        return { ok: false, message: "Nomor HP ini sudah tercatat di agen lain yang belum ditolak." }
      }
      return { ok: false, message: "Status agen gagal diubah. Coba lagi." }
    }
    if (!data) return { ok: false, message: "Status agen sudah berubah. Muat ulang halaman." }

    revalidatePath("/admin/agen")
    revalidatePath("/sales/agen")
    revalidatePath("/admin/laporan/performa")
    return { ok: true, message: DONE[status] }
  } catch (e) {
    return fromUnknownError(e)
  }
}
