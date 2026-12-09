"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  ChartColumn,
  Contact,
  Database,
  FileUp,
  GitCompareArrows,
  Handshake,
  LayoutDashboard,
  MapPinned,
  MessageSquareWarning,
  PackageMinus,
  PackagePlus,
  Router,
  Truck,
  Users,
} from "lucide-react"
import { cn } from "cn"

export const ADMIN_NAV = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/modem", label: "Modem", icon: Router },
  { href: "/admin/po", label: "Stok Masuk", icon: PackagePlus },
  { href: "/admin/distribusi", label: "Distribusi", icon: Truck },
  { href: "/admin/pelanggan", label: "Pelanggan", icon: Contact },
  { href: "/admin/peta", label: "Peta", icon: MapPinned },
  { href: "/admin/keluhan", label: "Keluhan", icon: MessageSquareWarning },
  { href: "/admin/penarikan", label: "Penarikan", icon: PackageMinus },
  { href: "/admin/impor", label: "Impor Laporan", icon: FileUp },
  { href: "/admin/rekonsiliasi", label: "Rekonsiliasi", icon: GitCompareArrows },
  { href: "/admin/laporan", label: "Laporan", icon: ChartColumn },
  { href: "/admin/sales", label: "Sales", icon: Users },
  { href: "/admin/agen", label: "Agen", icon: Handshake },
  { href: "/admin/master", label: "Master", icon: Database },
] as const

// Badge per menu (contoh: jumlah pengecualian terbuka), dikirim dari Server Component di layout
export type AdminNavBadges = Partial<Record<(typeof ADMIN_NAV)[number]["href"], React.ReactNode>>

// Daftar menu tanpa hook: bisa diprerender sebagai fallback <Suspense>.
// Item aktif berupa pill bg-tint text-primary-strong, ikon 20 px (DESIGN.md 5. Navigasi)
function AdminNavList({
  pathname,
  onNavigate,
  badges,
}: {
  pathname: string | null
  onNavigate?: () => void
  badges?: AdminNavBadges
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
              active ? "bg-tint text-primary-strong" : "text-muted-foreground hover:bg-tint/60 hover:text-ink"
            )}
          >
            <Icon className="size-5" />
            {label}
            {badges?.[href]}
          </Link>
        )
      })}
    </nav>
  )
}

function ActiveAdminNav({ onNavigate, badges }: { onNavigate?: () => void; badges?: AdminNavBadges }) {
  const pathname = usePathname()
  return <AdminNavList pathname={pathname} onNavigate={onNavigate} badges={badges} />
}

// usePathname() membaca URL: wajib di dalam <Suspense> (cacheComponents).
// Fallback = menu yang sama tanpa penanda aktif.
export function AdminNav({ onNavigate, badges }: { onNavigate?: () => void; badges?: AdminNavBadges }) {
  return (
    <React.Suspense fallback={<AdminNavList pathname={null} onNavigate={onNavigate} badges={badges} />}>
      <ActiveAdminNav onNavigate={onNavigate} badges={badges} />
    </React.Suspense>
  )
}
