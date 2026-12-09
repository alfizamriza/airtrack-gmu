import { formatPct, isBehind } from "@/lib/performance"
import { Badge } from "@/components/ui/badge"

// Sel capaian: badge peringatan kalau di bawah progres bulan
export function PctCell({ pct, monthProgress }: { pct: number | null; monthProgress: number }) {
  if (isBehind(pct, monthProgress)) {
    return (
      <Badge variant="warning" className="tabular-nums print:border print:border-current">
        {formatPct(pct)}
        <span className="sr-only"> (tertinggal)</span>
      </Badge>
    )
  }
  return <span className="tabular-nums">{formatPct(pct)}</span>
}

export function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="font-medium text-ink tabular-nums">{value}</dd>
    </div>
  )
}
