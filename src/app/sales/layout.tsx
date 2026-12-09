import type { Viewport } from "next"
import { Suspense } from "react"
import { SalesBottomNav } from "@/components/sales/sales-nav"
import { OfflineSync } from "@/components/sales/offline-sync"
import { getCurrentProfile } from "@/lib/auth"
import { THEME_COLOR } from "@/lib/roles"

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

// Antrean penjualan offline (F-23): butuh id user, jadi sesi dibaca di dalam <Suspense>
async function OfflineSyncLoader() {
  const profile = await getCurrentProfile()
  if (!profile || profile.role !== "sales") return null
  return <OfflineSync userId={profile.id} />
}

// Mobile-first, lebar dasar 360 px (DESIGN.md 7. Sales)
export default function SalesLayout({ children }: LayoutProps<"/sales">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <Suspense fallback={null}>
          <OfflineSyncLoader />
        </Suspense>
        {children}
      </main>
      <SalesBottomNav />
    </div>
  )
}
