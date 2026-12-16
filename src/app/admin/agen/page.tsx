import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { cn } from "cn"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatDateTime, formatNumber } from "@/lib/format"
import { AGENT_STATUS_LABEL, AGENT_STATUS_VARIANT, type AgentRecruitStatus } from "@/lib/agent"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortHead } from "@/components/table/sort-head"
import { parseSort, setSortParams, type SortState } from "@/lib/sort"
import { ReviewActions } from "./_components/review-actions"

export const metadata: Metadata = { title: "Agen" }

const PAGE_SIZE = 25
const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Menunggu verifikasi" },
  { value: "terverifikasi", label: "Terverifikasi" },
  { value: "ditolak", label: "Ditolak" },
  { value: "semua", label: "Semua" },
]

type SearchParams = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

const SORT_COLUMNS = {
  agen: "agent_name",
  dicatat: "recruited_at",
  status: "status",
  diperbarui: "updated_at",
} as const
type SortKey = keyof typeof SORT_COLUMNS
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[]

// Antrean verifikasi: paling lama dulu. Lainnya: terbaru diperbarui dulu.
function defaultSort(status: string): SortState<SortKey> {
  return status === "" ? { key: "dicatat", dir: "asc" } : { key: "diperbarui", dir: "desc" }
}

function href(status: string, page = 1, sort: SortState = defaultSort(status)) {
  const p = new URLSearchParams()
  if (status) p.set("status", status)
  setSortParams(p, sort, defaultSort(status))
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/agen?${s}` : "/admin/agen"
}

// Rekrutan agen/mitra dari sales. Terverifikasi = AGEN di laporan performa,
// dihitung pada tanggal verifikasi.
async function RecruitTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const statusParam = one(sp.status)
  const status = FILTERS.some((f) => f.value === statusParam) ? statusParam : ""
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE
  const waitingView = status === ""
  const sort = parseSort(sp, SORT_KEYS, defaultSort(status))
  const sortHref = (next: SortState<SortKey>) => href(status, 1, next)

  let query = supabase
    .from("agent_recruits")
    .select(
      "id, agent_name, agent_phone, note, status, recruited_at, verified_at, area:areas(name), sales:profiles!agent_recruits_sales_id_fkey(full_name, sales_agent_code), verifier:profiles!agent_recruits_verified_by_fkey(full_name)",
      { count: "exact" }
    )
    .order(SORT_COLUMNS[sort.key], { ascending: sort.dir === "asc" })
    .order("id", { ascending: sort.dir === "asc" })
    .range(from, from + PAGE_SIZE - 1)
  if (waitingView) query = query.eq("status", "calon")
  else if (status !== "semua") query = query.eq("status", status as AgentRecruitStatus)

  const { data, count, error } = await query
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data agen gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const rows = data.map((r) => ({
    ...r,
    salesLabel: r.sales
      ? r.sales.sales_agent_code
        ? `${r.sales.full_name} · ${r.sales.sales_agent_code}`
        : r.sales.full_name
      : "-",
  }))

  const statusCell = (r: (typeof rows)[number]) => (
    <span className="flex flex-col items-start gap-1">
      <Badge variant={AGENT_STATUS_VARIANT[r.status]}>{AGENT_STATUS_LABEL[r.status]}</Badge>
      {r.verified_at ? (
        <span className="text-[13px] text-muted-foreground tabular-nums">
          {formatDateTime(r.verified_at)}
          {r.verifier ? ` · ${r.verifier.full_name}` : ""}
        </span>
      ) : null}
    </span>
  )

  return (
    <>
      <nav aria-label="Filter status" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={href(f.value)}
            aria-current={status === f.value ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-primary/30",
              status === f.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-ink"
            )}
          >
            {f.label}
          </Link>
        ))}
      </nav>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0
          ? waitingView
            ? "Tidak ada calon agen yang menunggu verifikasi. Sales mencatat calon agen dari menu Rekrut agen di beranda."
            : "Tidak ada agen dengan status ini."
          : `${formatNumber(total)} agen · halaman ${page} dari ${pages}`}
      </p>

      {rows.length > 0 ? (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="Agen" sortKey="agen" sort={sort} href={sortHref} />
                  <TableHead>Sales</TableHead>
                  <SortHead label="Dicatat" sortKey="dicatat" sort={sort} href={sortHref} firstDir="desc" />
                  <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="max-w-80 whitespace-normal">
                      <span className="font-medium text-ink">{r.agent_name}</span>
                      <span className="block text-[13px] text-muted-foreground tabular-nums">
                        {r.agent_phone}
                        {r.area ? ` · ${r.area.name}` : ""}
                      </span>
                      {r.note ? <span className="block text-[13px] text-muted-foreground">{r.note}</span> : null}
                    </TableCell>
                    <TableCell className="text-ink">{r.salesLabel}</TableCell>
                    <TableCell className="text-ink tabular-nums">{formatDate(r.recruited_at)}</TableCell>
                    <TableCell>{statusCell(r)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end">
                        <ReviewActions id={r.id} status={r.status} name={r.agent_name} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 lg:hidden">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span className="font-medium text-ink">{r.agent_name}</span>
                  {statusCell(r)}
                </div>
                <span className="text-[13px] text-muted-foreground">
                  <span className="tabular-nums">{r.agent_phone}</span>
                  {r.area ? ` · ${r.area.name}` : ""}
                  <br />
                  Sales {r.salesLabel} · dicatat <span className="tabular-nums">{formatDate(r.recruited_at)}</span>
                </span>
                {r.note ? <span className="text-sm text-ink">{r.note}</span> : null}
                <ReviewActions id={r.id} status={r.status} name={r.agent_name} />
              </li>
            ))}
          </ul>

          {pages > 1 ? (
            <nav aria-label="Halaman" className="flex items-center justify-between gap-2">
              {page > 1 ? (
                <Button variant="outline" render={<Link href={href(status, page - 1, sort)} />} nativeButton={false}>
                  <ChevronLeft /> Sebelumnya
                </Button>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted-foreground tabular-nums">
                {page} / {pages}
              </span>
              {page < pages ? (
                <Button variant="outline" render={<Link href={href(status, page + 1, sort)} />} nativeButton={false}>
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

export default function AdminAgenPage({ searchParams }: PageProps<"/admin/agen">) {
  return (
    <>
      <PageHeader
        title="Agen"
        description="Agen/mitra baru yang direkrut sales. Setelah diverifikasi, agen dihitung sebagai AGEN di Laporan Performa pada tanggal verifikasi."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-full max-w-xl rounded-full" />
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <RecruitTable searchParams={searchParams} />
      </Suspense>
    </>
  )
}
