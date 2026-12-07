import { Suspense } from "react"
import Link from "next/link"
import { BrandMark } from "@/components/brand"
import { AdminNav } from "@/components/admin/admin-nav"
import { AdminMobileNav } from "@/components/admin/mobile-nav"
import { AdminUser } from "@/components/admin/admin-user"
import { ScanLookup } from "@/components/admin/scan-lookup"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-8 border-r border-border bg-card p-4 md:flex">
        <Link href="/admin/dashboard" className="rounded-full px-2 pt-2 outline-none focus-visible:ring-2 focus-visible:ring-primary/30">
          <BrandMark />
        </Link>
        <AdminNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-8">
          <div className="flex items-center gap-1 md:hidden">
            <AdminMobileNav />
            <BrandMark />
          </div>
          <div className="ml-auto flex items-center gap-2 md:gap-3">
            <ScanLookup />
            <div className="hidden sm:block">
              <Suspense fallback={<Skeleton className="h-8 w-28 rounded-full" />}>
                <AdminUser />
              </Suspense>
            </div>
            <LogoutButton compact />
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-6 md:gap-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}
