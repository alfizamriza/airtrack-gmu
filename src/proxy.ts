import type { NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    // Semua rute kecuali aset statis, gambar, dan link publik laporan /r/<token>
    // (/r/ tidak butuh login; datanya diperiksa lewat token di performance_report_shared)
    "/((?!_next/static|_next/image|favicon.ico|images/|r/|.*\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)",
  ],
}
