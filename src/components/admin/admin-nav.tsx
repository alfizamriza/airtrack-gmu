"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { Database, LayoutDashboard, PackagePlus, Router, Truck, Users } from "lucide-react"
import { cn } from "cn"

export const ADMIN_NAV = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/modem", label: "Modem", icon: Router },
  { href: "/admin/po", label: "Stok Masuk", icon: PackagePlus },
  { href: "/admin/distribusi", label: "Distribusi", icon: Truck },
  { href: "/admin/sales", label: "Sales", icon: Users },
  { href: "/admin/master", label: "Master", icon: Database },
] as const

// Daftar menu tanpa hook: bisa diprerender sebagai fallback <Suspense>.
// Item aktif berupa pill bg-tint text-primary-strong, ikon 20 px (DESIGN.md 5. Navigasi)
function AdminNavList({
  pathname,
  onNavigate,
}: {
  pathname: string | null
  onNavigate?: () => void
}) {
  return (
    <nav aria-label="Menu admin" className="flex flex-col gap-1">
      {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
        const active = !!pathname && (pathname === href || pathname.startsWith(href + "/"))
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-11 items-center gap-3 rounded-full px-4 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              active
                ? "bg-tint text-primary-strong"
                : "text-muted-foreground hover:bg-tint/60 hover:text-ink"
            )}
          >
            <Icon className="size-5" />
            {label}
          </Link>
        )
      })}
    </nav>
  )
}

function ActiveAdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()
  return <AdminNavList pathname={pathname} onNavigate={onNavigate} />
}

// usePathname() membaca URL: wajib di dalam <Suspense> (cacheComponents).
// Fallback = menu yang sama tanpa penanda aktif.
export function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <React.Suspense fallback={<AdminNavList pathname={null} onNavigate={onNavigate} />}>
      <ActiveAdminNav onNavigate={onNavigate} />
    </React.Suspense>
  )
}
