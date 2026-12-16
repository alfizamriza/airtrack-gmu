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
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { SortHead } from "@/components/table/sort-head"
import { compareValues, parseSort, setSortParams, type SortState } from "@/lib/sort"
import { ImportPanel } from "./_components/import-panel"

export const metadata: Metadata = { title: "Impor laporan" }

function periodLabel(period: string): string {
  const [y, m] = period.split("-")
  return `${MONTH_NAME_ID[Number(m) - 1] ?? m} ${y}`
}

type SearchParams = Record<string, string | string[] | undefined>
const SORT_KEYS = ["waktu", "file", "bulan", "baris", "cocok", "pengimpor"] as const
type SortKey = (typeof SORT_KEYS)[number]
const DEFAULT_SORT: SortState<SortKey> = { key: "waktu", dir: "desc" }

function sortHref(next: SortState) {
  const p = new URLSearchParams()
  setSortParams(p, next, DEFAULT_SORT)
  const s = p.toString()
  return s ? `/admin/impor?${s}#riwayat-impor` : "/admin/impor#riwayat-impor"
}

// F-27: riwayat impor (30 terakhir)
async function ImportHistory({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sort = parseSort(await searchParams, SORT_KEYS, DEFAULT_SORT)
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

  const value: Record<SortKey, (b: NonNullable<typeof data>[number]) => unknown> = {
    waktu: (b) => b.created_at,
    file: (b) => b.file_name,
    bulan: (b) => b.period,
    baris: (b) => b.rows_total,
    cocok: (b) => b.rows_matched,
    pengimpor: (b) => b.importer?.full_name,
  }
  const rows = [...data].sort(
    (a, b) => compareValues(value[sort.key](a), value[sort.key](b), sort.dir) || b.id - a.id
  )
  const num = { firstDir: "desc", align: "right", className: "text-right" } as const

  return (
    <>
      <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <SortHead label="Waktu" sortKey="waktu" sort={sort} href={sortHref} firstDir="desc" />
              <SortHead label="File" sortKey="file" sort={sort} href={sortHref} />
              <SortHead label="Bulan" sortKey="bulan" sort={sort} href={sortHref} firstDir="desc" />
              <SortHead label="Baris" sortKey="baris" sort={sort} href={sortHref} {...num} />
              <SortHead label="Cocok" sortKey="cocok" sort={sort} href={sortHref} {...num} />
              <SortHead label="Pengimpor" sortKey="pengimpor" sort={sort} href={sortHref} />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => (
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
        {rows.map((b) => (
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

export default function ImportPage({ searchParams }: PageProps<"/admin/impor">) {
  return (
    <>
      <PageHeader
        title="Impor laporan"
        description="Unggah laporan order MyRepublic (32 kolom). Data langganan dan tagihan disimpan, lalu SN dicocokkan dengan penjualan sales."
      />
      <ImportPanel />
      <section aria-labelledby="riwayat-impor" className="flex flex-col gap-4">
        <h2 id="riwayat-impor" className="scroll-mt-6 text-lg font-semibold tracking-tight text-ink">
          Riwayat impor
        </h2>
        <Suspense fallback={<Skeleton className="h-48 rounded-3xl" />}>
          <ImportHistory searchParams={searchParams} />
        </Suspense>
      </section>
    </>
  )
}
