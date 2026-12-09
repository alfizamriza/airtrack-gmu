import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDateTime, formatNumber } from "@/lib/format"
import { MONTH_NAME_ID } from "@/lib/report-import"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ImportPanel } from "./_components/import-panel"

export const metadata: Metadata = { title: "Impor laporan" }

function periodLabel(period: string): string {
  const [y, m] = period.split("-")
  return `${MONTH_NAME_ID[Number(m) - 1] ?? m} ${y}`
}

// F-27: riwayat impor
async function ImportHistory() {
  await requireProfile("admin")
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("import_batches")
    .select("id, file_name, period, rows_total, rows_matched, created_at, importer:profiles!import_batches_imported_by_fkey(full_name)")
    .order("created_at", { ascending: false })
    .limit(30)

  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Riwayat impor gagal dimuat. Muat ulang halaman.
      </p>
    )
  }
  if (data.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card p-6 text-center text-muted-foreground">
        Belum ada impor. Riwayat muncul di sini setelah file pertama disimpan.
      </p>
    )
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Waktu</TableHead>
              <TableHead>File</TableHead>
              <TableHead>Bulan</TableHead>
              <TableHead className="text-right">Baris</TableHead>
              <TableHead className="text-right">Cocok</TableHead>
              <TableHead>Pengimpor</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((b) => (
              <TableRow key={b.id}>
                <TableCell className="text-muted-foreground tabular-nums">{formatDateTime(b.created_at)}</TableCell>
                <TableCell className="max-w-64 truncate" title={b.file_name}>
                  {b.file_name}
                </TableCell>
                <TableCell>{periodLabel(b.period)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.rows_total)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.rows_matched)}</TableCell>
                <TableCell>{b.importer?.full_name ?? "-"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden">
        {data.map((b) => (
          <li key={b.id} className="flex flex-col gap-1 rounded-3xl border border-border bg-card p-4">
            <span className="truncate font-medium text-ink">{b.file_name}</span>
            <span className="text-sm text-ink">
              {periodLabel(b.period)} · {formatNumber(b.rows_total)} baris · {formatNumber(b.rows_matched)} cocok
            </span>
            <span className="text-[13px] text-muted-foreground">
              {formatDateTime(b.created_at)} · {b.importer?.full_name ?? "-"}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function ImportPage() {
  return (
    <>
      <PageHeader
        title="Impor laporan"
        description="Unggah laporan order MyRepublic (32 kolom). Data langganan dan tagihan disimpan, lalu SN dicocokkan dengan penjualan sales."
      />
      <ImportPanel />
      <section aria-labelledby="riwayat-impor" className="flex flex-col gap-4">
        <h2 id="riwayat-impor" className="text-lg font-semibold tracking-tight text-ink">
          Riwayat impor
        </h2>
        <Suspense fallback={<Skeleton className="h-48 rounded-3xl" />}>
          <ImportHistory />
        </Suspense>
      </section>
    </>
  )
}
