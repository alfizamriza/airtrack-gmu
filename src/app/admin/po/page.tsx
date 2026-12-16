import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronRight } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatNumber } from "@/lib/format"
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
import { SortHead } from "@/components/table/sort-head"
import { compareValues, parseSort, setSortParams, type SortState } from "@/lib/sort"
import { BatchStatusBadge, DiffBadge } from "./_components/batch-status"
import { CreateBatchDialog } from "./_components/create-batch-dialog"

export const metadata: Metadata = { title: "Stok Masuk" }

type SearchParams = Record<string, string | string[] | undefined>
const SORT_KEYS = ["po", "terima", "diharapkan", "discan", "selisih", "status"] as const
type SortKey = (typeof SORT_KEYS)[number]
// Bawaan: status (terbuka dulu), lalu tanggal terima terbaru
const DEFAULT_SORT: SortState<SortKey> = { key: "status", dir: "asc" }

function sortHref(next: SortState) {
  const p = new URLSearchParams()
  setSortParams(p, next, DEFAULT_SORT)
  const s = p.toString()
  return s ? `/admin/po?${s}` : "/admin/po"
}

async function BatchList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sort = parseSort(await searchParams, SORT_KEYS, DEFAULT_SORT)
  const supabase = await createClient()
  const { data, error } = await supabase
    .from("stock_batches")
    .select("id, po_number, received_at, qty_expected, status, devices(count)")
    .order("status", { ascending: true })
    .order("received_at", { ascending: false })
    .order("id", { ascending: false })

  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Daftar batch gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  type Row = NonNullable<typeof data>[number] & { scanned: number }
  const value: Record<SortKey, (b: Row) => unknown> = {
    po: (b) => b.po_number,
    terima: (b) => b.received_at,
    diharapkan: (b) => b.qty_expected,
    discan: (b) => b.scanned,
    selisih: (b) => b.scanned - b.qty_expected,
    status: (b) => b.status,
  }
  // Urutan asli dari database (status, tanggal terima terbaru) jadi pemecah seri
  const rows = data
    .map((b, i) => ({ ...b, scanned: b.devices[0]?.count ?? 0, i }))
    .sort((a, b) => compareValues(value[sort.key](a), value[sort.key](b), sort.dir) || a.i - b.i)
  const num = { firstDir: "desc", align: "right", className: "text-right" } as const

  if (rows.length === 0) {
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
        Belum ada batch PO. Buat batch untuk mulai scan modem masuk.
      </div>
    )
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <SortHead label="Nomor PO" sortKey="po" sort={sort} href={sortHref} />
              <SortHead label="Tanggal terima" sortKey="terima" sort={sort} href={sortHref} firstDir="desc" />
              <SortHead label="Diharapkan" sortKey="diharapkan" sort={sort} href={sortHref} {...num} />
              <SortHead label="Sudah discan" sortKey="discan" sort={sort} href={sortHref} {...num} />
              <SortHead label="Selisih" sortKey="selisih" sort={sort} href={sortHref} />
              <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
              <TableHead className="w-px">
                <span className="sr-only">Buka</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((b) => (
              <TableRow key={b.id} className="relative">
                <TableCell className="font-mono font-medium">
                  <Link
                    href={`/admin/po/${b.id}`}
                    className="outline-none after:absolute after:inset-0 focus-visible:underline"
                  >
                    {b.po_number}
                  </Link>
                </TableCell>
                <TableCell className="tabular-nums">{formatDate(b.received_at)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.qty_expected)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(b.scanned)}</TableCell>
                <TableCell>
                  <DiffBadge expected={b.qty_expected} scanned={b.scanned} />
                </TableCell>
                <TableCell>
                  <BatchStatusBadge status={b.status} />
                </TableCell>
                <TableCell>
                  <ChevronRight className="size-5 text-muted-foreground" />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {rows.map((b) => (
          <li key={b.id}>
            <Link
              href={`/admin/po/${b.id}`}
              className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="font-mono font-medium text-ink">{b.po_number}</span>
                <span className="text-[13px] text-muted-foreground tabular-nums">
                  {formatDate(b.received_at)} · {formatNumber(b.scanned)}/{formatNumber(b.qty_expected)} discan
                </span>
                <span className="flex flex-wrap gap-1">
                  <BatchStatusBadge status={b.status} />
                  <DiffBadge expected={b.qty_expected} scanned={b.scanned} />
                </span>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

export default function PoPage({ searchParams }: PageProps<"/admin/po">) {
  return (
    <>
      <PageHeader
        title="Stok masuk"
        description="Batch PO dari MyRepublic. Buka batch untuk scan modem masuk ke gudang."
        actions={<CreateBatchDialog />}
      />
      <Suspense fallback={<Skeleton className="h-80 w-full rounded-3xl" />}>
        <BatchList searchParams={searchParams} />
      </Suspense>
    </>
  )
}
