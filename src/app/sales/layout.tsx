import type { Viewport } from "next"
import { SalesBottomNav } from "@/components/sales/sales-nav"
import { THEME_COLOR } from "@/lib/roles"

export const viewport: Viewport = {
  themeColor: THEME_COLOR,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
}

// Mobile-first, lebar dasar 360 px (DESIGN.md 7. Sales)
export default function SalesLayout({ children }: LayoutProps<"/sales">) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col pb-[calc(5rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <SalesBottomNav />
    </div>
  )
}
