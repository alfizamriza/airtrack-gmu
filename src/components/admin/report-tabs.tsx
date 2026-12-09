import Link from "next/link"
import { cn } from "cn"

const TABS = [
  { value: "performa", label: "Performa", href: "/admin/laporan/performa" },
  { value: "sales", label: "Per sales", href: "/admin/laporan/sales" },
] as const

// Tab halaman Laporan. Tab aktif dikirim dari halaman (tanpa hook), jadi bisa diprerender.
export function ReportTabs({ active }: { active: (typeof TABS)[number]["value"] }) {
  return (
    <nav aria-label="Jenis laporan" className="flex w-fit gap-1 rounded-full bg-neutral p-1 print:hidden">
      {TABS.map((t) => (
        <Link
          key={t.value}
          href={t.href}
          aria-current={active === t.value ? "page" : undefined}
          className={cn(
            "flex h-10 items-center rounded-full px-5 text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
            active === t.value ? "bg-card text-ink shadow-sm" : "text-muted-foreground hover:text-ink"
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  )
}
