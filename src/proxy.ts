import type { NextRequest } from "next/server"
import { updateSession } from "@/lib/supabase/proxy"

export async function proxy(request: NextRequest) {
  return updateSession(request)
}

export const config = {
  matcher: [
    // Semua rute kecuali aset statis, gambar, link publik laporan /r/<token>, dan manifest + ikon aplikasi
    // (/r/ tidak butuh login; datanya diperiksa lewat token di performance_report_shared.
    //  Browser mengambil manifest tanpa cookie, jadi manifest dan ikon harus publik.)
    "/((?!_next/static|_next/image|favicon.ico|images/|r/|manifest.webmanifest|icon/|apple-icon|.*\.(?:svg|png|jpg|jpeg|gif|webp|mp3)$).*)",
  ],
}
