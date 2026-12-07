import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import type { Database } from "@/types/database"
import { ROLE_HOME } from "@/lib/roles"

const PUBLIC_PATHS = ["/login"]
const PASSWORD_PATH = "/akun/password"

// Pemeriksaan awal di proxy. Layout dan server action tetap memeriksa ulang
// lewat src/lib/auth.ts (proxy bukan satu-satunya lapisan otorisasi).
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Jangan taruh kode lain di antara createServerClient dan getClaims().
  const { data } = await supabase.auth.getClaims()
  const userId = data?.claims?.sub

  const path = request.nextUrl.pathname
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"))

  // Redirect yang tetap membawa cookie sesi yang baru disegarkan
  const redirectTo = (target: string) => {
    const url = request.nextUrl.clone()
    url.pathname = target
    url.search = ""
    const res = NextResponse.redirect(url)
    response.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  if (!userId) {
    return isPublic ? response : redirectTo("/login")
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, must_change_password, is_active")
    .eq("id", userId)
    .maybeSingle()

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut()
    const res = redirectTo("/login")
    res.cookies.getAll().forEach((c) => {
      if (c.name.startsWith("sb-")) res.cookies.delete(c.name)
    })
    request.cookies.getAll().forEach((c) => {
      if (c.name.startsWith("sb-")) res.cookies.delete(c.name)
    })
    return res
  }

  const home = ROLE_HOME[profile.role]

  if (profile.must_change_password) {
    return path === PASSWORD_PATH ? response : redirectTo(PASSWORD_PATH)
  }

  if (isPublic || path === "/" || path === PASSWORD_PATH) {
    return path === PASSWORD_PATH ? response : redirectTo(home)
  }

  if (path.startsWith("/admin") && profile.role !== "admin") return redirectTo(home)
  if (path.startsWith("/sales") && profile.role !== "sales") return redirectTo(home)

  return response
}
