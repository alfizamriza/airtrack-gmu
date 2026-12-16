"use client"

import * as React from "react"
import { Download, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

export type SalesCounts = {
  held: number
  sold: number
  notActive: number
  aktif: number
  suspended: number
  menunggu: number
}
export type SalesRow = SalesCounts & { name: string; code: string | null; area: string; asm: string }
export type SalesSection = { name: string | null; rows: SalesRow[]; subtotal: SalesCounts }
export type StaleRow = { sn: string; holder: string; since: string; days: number }
export type AreaStockSummary = { name: string; gudang: number; dibawa: number; total: number; stale: number }

const HEAD = [
  "Sales",
  "Kode sales",
  "Area",
  "ASM",
  "Modem dipegang",
  "Terjual (input sales)",
  "Belum aktif",
  "Aktif (saat ini)",
  "Bermasalah: Suspended, Dismantle, Tidak bayar (saat ini)",
  "Menunggu cocok (saat ini)",
]

const nums = (c: SalesCounts) => [c.held, c.sold, c.notActive, c.aktif, c.suspended, c.menunggu]

// F-35: ekspor tabel per sales + umur stok ke Excel, dibuat di browser
export function SalesExport({
  fileSuffix,
  periodLabel,
  groupLabel,
  sections,
  total,
  stale,
  staleDays,
  areaStock,
  areaTotal,
}: {
  fileSuffix: string // YYYY-MM
  periodLabel: string
  groupLabel: string | null
  sections: SalesSection[]
  total: SalesCounts
  stale: StaleRow[]
  staleDays: number
  areaStock: AreaStockSummary[]
  areaTotal: Omit<AreaStockSummary, "name">
}) {
  const [pending, setPending] = React.useState(false)

  async function onExport() {
    setPending(true)
    try {
      const XLSX = await import("xlsx")
      const aoa: (string | number)[][] = [
        [`Laporan per sales · ${periodLabel}`],
        ["Terjual dan Belum aktif mengikuti periode; Aktif, Bermasalah, Menunggu cocok mengikuti keadaan saat ini."],
        [],
        HEAD,
      ]
      for (const s of sections) {
        if (groupLabel) aoa.push([`${groupLabel}: ${s.name ?? `Tanpa ${groupLabel}`}`])
        for (const r of s.rows) aoa.push([r.name, r.code ?? "", r.area, r.asm, ...nums(r)])
        if (groupLabel) aoa.push([`Subtotal ${s.name ?? `Tanpa ${groupLabel}`}`, "", "", "", ...nums(s.subtotal)])
      }
      aoa.push(["Total", "", "", "", ...nums(total)])
      const ws = XLSX.utils.aoa_to_sheet(aoa)
      ws["!cols"] = [{ wch: 28 }, { wch: 12 }, { wch: 22 }, { wch: 34 }, ...HEAD.slice(4).map(() => ({ wch: 14 }))]

      const staleAoa: (string | number)[][] = [
        [`Modem dibawa sales lebih dari ${staleDays} hari tanpa terjual`],
        [],
        ["SN", "Pemegang", "Dibawa sejak", "Umur (hari)"],
        ...stale.map((d) => [d.sn, d.holder, d.since, d.days]),
      ]
      const ws2 = XLSX.utils.aoa_to_sheet(staleAoa)
      ws2["!cols"] = [{ wch: 18 }, { wch: 28 }, { wch: 14 }, { wch: 12 }]

      const areaAoa: (string | number)[][] = [
        ["Stok belum terjual per area (keadaan saat ini)"],
        [],
        ["Area", "Di gudang", "Dibawa sales", "Total belum terjual", `Lewat ${staleDays} hari`],
        ...areaStock.map((a) => [a.name, a.gudang, a.dibawa, a.total, a.stale]),
        ["Total GMU", areaTotal.gudang, areaTotal.dibawa, areaTotal.total, areaTotal.stale],
      ]
      const ws3 = XLSX.utils.aoa_to_sheet(areaAoa)
      ws3["!cols"] = [{ wch: 28 }, { wch: 12 }, { wch: 14 }, { wch: 20 }, { wch: 16 }]

      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "Per sales")
      XLSX.utils.book_append_sheet(wb, ws3, "Stok per area")
      XLSX.utils.book_append_sheet(wb, ws2, "Umur stok")
      XLSX.writeFile(wb, `laporan-sales-${fileSuffix}.xlsx`)
    } catch {
      toast.error("File Excel gagal dibuat. Coba lagi.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Button variant="outline" onClick={onExport} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <Download />}
      Ekspor Excel
    </Button>
  )
}
