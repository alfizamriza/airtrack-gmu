"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { ClipboardList, House, Router, ShoppingBag, Users } from "lucide-react"
import { cn } from "cn"

const SALES_NAV = [
  { href: "/sales/beranda", label: "Beranda", icon: House },
  { href: "/sales/modem", label: "Modem", icon: Router },
  { href: "/sales/jual", label: "Jual", icon: ShoppingBag },
  { href: "/sales/followup", label: "Follow-up", icon: ClipboardList },
  { href: "/sales/pelanggan", label: "Pelanggan", icon: Users },
] as const

// Navigasi bawah: putih, item aktif = ikon dalam pill bg-primary text-white (DESIGN.md 5)
function SalesNavList({ pathname }: { pathname: string | null }) {
  return (
    <ul className="mx-auto grid max-w-md grid-cols-5">
      {SALES_NAV.map(({ href, label, icon: Icon }) => {
        const active = !!pathname && (pathname === href || pathname.startsWith(href + "/"))
        return (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl text-[13px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <span
                className={cn(
                  "flex h-8 w-12 items-center justify-center rounded-full transition-colors",
                  active ? "bg-primary text-primary-foreground" : "text-muted-foreground"
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className={active ? "text-primary-strong" : "text-muted-foreground"}>{label}</span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function ActiveSalesNav() {
  return <SalesNavList pathname={usePathname()} />
}

export function SalesBottomNav() {
  return (
    <nav
      aria-label="Menu sales"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card px-2 pb-[env(safe-area-inset-bottom)]"
    >
      {/* usePathname() wajib di dalam <Suspense> (CLAUDE.md pola 6) */}
      <React.Suspense fallback={<SalesNavList pathname={null} />}>
        <ActiveSalesNav />
      </React.Suspense>
    </nav>
  )
}
