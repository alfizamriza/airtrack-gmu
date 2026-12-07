import { Suspense } from "react"
import { redirect } from "next/navigation"
import { getCurrentProfile, ROLE_HOME } from "@/lib/auth"

// Beranda akar: arahkan ke beranda sesuai peran (proxy biasanya sudah mengarahkan lebih dulu).
async function RoleRedirect(): Promise<null> {
  const profile = await getCurrentProfile()
  if (!profile) redirect("/login")
  redirect(ROLE_HOME[profile.role])
}

export default function Home() {
  return (
    <Suspense>
      <RoleRedirect />
    </Suspense>
  )
}
