import Link from "next/link"
import { cn } from "cn"

export type SegmentTab = { value: string; label: string; href: string; count?: number }

// Tab berupa tautan (?tab=...) di halaman sales. Nilai aktif dibaca dari searchParams di dalam <Suspense>.
export function SegmentTabs({ label, tabs, active }: { label: string; tabs: SegmentTab[]; active: string }) {
  return (
    <nav
      aria-label={label}
      className="grid gap-1 rounded-full bg-neutral p-1"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map((t) => (
        <Link
          key={t.value}
          href={t.href}
          replace
          aria-current={active === t.value ? "page" : undefined}
          className={cn(
            "flex h-10 items-center justify-center gap-1.5 rounded-full text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
            active === t.value ? "bg-card text-ink shadow-sm" : "text-muted-foreground"
          )}
        >
          {t.label}
          {t.count ? <span className="tabular-nums">({t.count})</span> : null}
        </Link>
      ))}
    </nav>
  )
}
