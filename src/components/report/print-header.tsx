import { formatDateTime } from "@/lib/format"
import { periodLabel } from "@/lib/performance"

// Judul yang hanya muncul di PDF / hasil cetak
export function PrintHeader({ period, generatedAt }: { period: string; generatedAt: Date }) {
  return (
    <div className="hidden border-b border-border pb-2 print:flex print:items-end print:justify-between">
      <div className="flex flex-col">
        <span className="text-lg font-semibold tracking-tight text-ink">MORA AIR | Dashboard Monitoring Tim MORA</span>
        <span className="text-sm text-ink">Periode {periodLabel(period)}</span>
      </div>
      <span className="text-[12px] text-muted-foreground">Dibuat {formatDateTime(generatedAt)}</span>
    </div>
  )
}
