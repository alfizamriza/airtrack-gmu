import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { DEVICE_STATUS_LABEL, DEVICE_STATUSES, isDeviceStatus } from "@/lib/device-status"
import { formatDateTime, formatNumber } from "@/lib/format"
import { parseSort, setSortParams, type SortState } from "@/lib/sort"
import { SortHead } from "@/components/table/sort-head"
import { PageHeader } from "@/components/page-header"
import { DeviceStatusBadge } from "@/components/device-status-badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ModemFilters, type ModemFilterValues } from "./_components/modem-filters"

export const metadata: Metadata = { title: "Modem" }

const PAGE_SIZE = 25
// Nilai khusus filter pemegang: modem tanpa pemegang (di gudang / rusak / dll.)
const NO_HOLDER = "tanpa"

type SearchParams = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

// Hanya karakter SN/IMEI. Mencegah karakter khusus PostgREST (koma, kurung, titik) masuk ke filter .or()
function sanitizeSearch(q: string): string {
  return q.replace(/[^A-Za-z0-9-]/g, "").slice(0, 40)
}

const SORT_COLUMNS = {
  sn: "serial_number",
  imei: "imei",
  status: "status",
  diperbarui: "updated_at",
} as const
type SortKey = keyof typeof SORT_COLUMNS
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[]
const DEFAULT_SORT: SortState<SortKey> = { key: "diperbarui", dir: "desc" }

function pageHref(values: ModemFilterValues, page: number, sort: SortState = DEFAULT_SORT) {
  const p = new URLSearchParams()
  if (values.q) p.set("q", values.q)
  if (values.status) p.set("status", values.status)
  if (values.holder) p.set("holder", values.holder)
  if (values.batch) p.set("batch", values.batch)
  setSortParams(p, sort, DEFAULT_SORT)
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/modem?${s}` : "/admin/modem"
}

async function ModemList({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const values: ModemFilterValues = {
    q: sanitizeSearch(one(sp.q)),
    status: isDeviceStatus(one(sp.status)) ? one(sp.status) : "",
    holder: one(sp.holder),
    batch: /^\d+$/.test(one(sp.batch)) ? one(sp.batch) : "",
  }
  const sort = parseSort(sp, SORT_KEYS, DEFAULT_SORT)
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE
  const sortHref = (next: SortState<SortKey>) => pageHref(values, 1, next)

  let query = supabase
    .from("devices")
    .select(
      "id, serial_number, imei, status, updated_at, holder:profiles!devices_holder_id_fkey(full_name, sales_agent_code), material:materials(name), batch:stock_batches(id, po_number)",
      { count: "exact" }
    )
    .order(SORT_COLUMNS[sort.key], { ascending: sort.dir === "asc", nullsFirst: false })
    .order("id", { ascending: sort.dir === "asc" })
    .range(from, from + PAGE_SIZE - 1)

  if (values.q) query = query.or(`serial_number.ilike.%${values.q}%,imei.ilike.%${values.q}%`)
  if (isDeviceStatus(values.status)) query = query.eq("status", values.status)
  if (values.holder === NO_HOLDER) query = query.is("holder_id", null)
  else if (/^[0-9a-f-]{36}$/i.test(values.holder)) query = query.eq("holder_id", values.holder)
  if (values.batch) query = query.eq("batch_id", Number(values.batch))

  const [devicesRes, salesRes, batchesRes] = await Promise.all([
    query,
    supabase.from("profiles").select("id, full_name, sales_agent_code").eq("role", "sales").order("full_name"),
    supabase.from("stock_batches").select("id, po_number").order("id", { ascending: false }).limit(200),
  ])

  if (devicesRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data modem gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const rows = devicesRes.data
  const total = devicesRes.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtered = !!(values.q || values.status || values.holder || values.batch)

  return (
    <>
      <ModemFilters
        values={values}
        sort={sort}
        defaultSort={DEFAULT_SORT}
        statuses={[
          { value: "", label: "Semua status" },
          ...DEVICE_STATUSES.map((s) => ({ value: s, label: DEVICE_STATUS_LABEL[s] })),
        ]}
        holders={[
          { value: "", label: "Semua pemegang" },
          { value: NO_HOLDER, label: "Tanpa pemegang (gudang)" },
          ...(salesRes.data ?? []).map((s) => ({
            value: s.id,
            label: s.sales_agent_code ? `${s.full_name} · ${s.sales_agent_code}` : s.full_name,
          })),
        ]}
        batches={[
          { value: "", label: "Semua batch" },
          ...(batchesRes.data ?? []).map((b) => ({ value: String(b.id), label: `PO ${b.po_number}` })),
        ]}
      />

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0
          ? filtered
            ? "Tidak ada modem yang cocok dengan filter."
            : "Belum ada modem. Modem masuk lewat menu Stok Masuk."
          : `${formatNumber(total)} modem${filtered ? " cocok dengan filter" : ""} · halaman ${page} dari ${pages}`}
      </p>

      {rows.length > 0 ? (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="SN" sortKey="sn" sort={sort} href={sortHref} />
                  <SortHead label="IMEI" sortKey="imei" sort={sort} href={sortHref} />
                  <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
                  <TableHead>Pemegang</TableHead>
                  <TableHead>Batch PO</TableHead>
                  <TableHead>Material</TableHead>
                  <SortHead label="Diperbarui" sortKey="diperbarui" sort={sort} href={sortHref} firstDir="desc" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((d) => (
                  <TableRow key={d.id} className="relative">
                    <TableCell className="font-mono font-medium tabular-nums">
                      <Link
                        href={`/admin/modem/${encodeURIComponent(d.serial_number)}`}
                        className="outline-none after:absolute after:inset-0 focus-visible:underline"
                      >
                        {d.serial_number}
                      </Link>
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground tabular-nums">{d.imei ?? "-"}</TableCell>
                    <TableCell>
                      <DeviceStatusBadge status={d.status} />
                    </TableCell>
                    <TableCell>{d.holder?.full_name ?? <span className="text-muted-foreground">-</span>}</TableCell>
                    <TableCell className="font-mono">{d.batch ? d.batch.po_number : "-"}</TableCell>
                    <TableCell className="max-w-48 truncate" title={d.material?.name}>
                      {d.material?.name ?? "-"}
                    </TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">{formatDateTime(d.updated_at)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((d) => (
              <li key={d.id}>
                <Link
                  href={`/admin/modem/${encodeURIComponent(d.serial_number)}`}
                  className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="font-mono font-medium text-ink tabular-nums break-all">{d.serial_number}</span>
                    <DeviceStatusBadge status={d.status} />
                    <span className="text-[13px] text-muted-foreground">
                      {d.holder?.full_name ?? "Tanpa pemegang"}
                      {d.batch ? ` · PO ${d.batch.po_number}` : null}
                    </span>
                  </div>
                  <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>

          {pages > 1 ? (
            <nav aria-label="Halaman" className="flex items-center justify-between gap-2">
              {page > 1 ? (
                <Button variant="outline" render={<Link href={pageHref(values, page - 1, sort)} />} nativeButton={false}>
                  <ChevronLeft /> Sebelumnya
                </Button>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted-foreground tabular-nums">
                {page} / {pages}
              </span>
              {page < pages ? (
                <Button variant="outline" render={<Link href={pageHref(values, page + 1, sort)} />} nativeButton={false}>
                  Berikutnya <ChevronRight />
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </>
      ) : null}
    </>
  )
}

export default function ModemPage({ searchParams }: PageProps<"/admin/modem">) {
  return (
    <>
      <PageHeader
        title="Data modem"
        description="Semua modem per SN: status, pemegang, dan batch PO. Buka SN untuk melihat riwayat."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-3xl" />
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <ModemList searchParams={searchParams} />
      </Suspense>
    </>
  )
}
