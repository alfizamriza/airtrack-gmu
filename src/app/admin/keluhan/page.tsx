import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatNumber } from "@/lib/format"
import {
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABEL,
  TICKET_STATUSES,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_VARIANT,
  isTicketCategory,
  isTicketStatus,
  ticketAgeDays,
  ticketOverdueCutoff,
} from "@/lib/customer"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortHead } from "@/components/table/sort-head"
import { parseSort, setSortParams, type SortState } from "@/lib/sort"
import {
  ESCALATION_SALE_COLUMNS,
  ESCALATION_TICKET_COLUMNS,
  toEscalationData,
  type EscalationData,
} from "@/lib/escalation"
import { EscalationProvider, EscalationToolbar, RowCheck, SelectAllCheck } from "./_components/escalation-select"
import { TicketFilters, type TicketFilterValues } from "./_components/ticket-filters"

export const metadata: Metadata = { title: "Keluhan" }

const PAGE_SIZE = 25
const UUID = /^[0-9a-f-]{36}$/i

type SearchParams = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

function sanitizeSearch(q: string): string {
  return q
    .replace(/[^\p{L}\p{N} '-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
}

const SORT_COLUMNS = {
  no: "id",
  jenis: "category",
  status: "status",
  dibuat: "created_at",
} as const
type SortKey = keyof typeof SORT_COLUMNS
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[]

// Bawaan: keluhan terbuka diurutkan dari yang terlama (paling mendesak), selain itu terbaru dulu
function defaultSort(v: TicketFilterValues): SortState<SortKey> {
  return { key: "dibuat", dir: v.status === "" || v.lama === "terlambat" ? "asc" : "desc" }
}

function pageHref(v: TicketFilterValues, page: number, sort: SortState = defaultSort(v)) {
  const p = new URLSearchParams()
  for (const [k, val] of Object.entries(v)) if (val) p.set(k, val)
  setSortParams(p, sort, defaultSort(v))
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/keluhan?${s}` : "/admin/keluhan"
}

function AgeCell({ days, overdue }: { days: number; overdue: boolean }) {
  return (
    <span
      className={overdue ? "font-medium text-danger-foreground tabular-nums" : "text-muted-foreground tabular-nums"}
    >
      {days === 0 ? "Hari ini" : `${days} hari`}
    </span>
  )
}

async function TicketTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const statusParam = one(sp.status)
  const values: TicketFilterValues = {
    q: sanitizeSearch(one(sp.q)),
    status: statusParam === "semua" || isTicketStatus(statusParam) ? statusParam : "",
    kategori: isTicketCategory(one(sp.kategori)) ? one(sp.kategori) : "",
    area: /^\d+$/.test(one(sp.area)) ? one(sp.area) : "",
    sales: UUID.test(one(sp.sales)) ? one(sp.sales) : "",
    lama: one(sp.lama) === "terlambat" ? "terlambat" : "",
  }
  const sort = parseSort(sp, SORT_KEYS, defaultSort(values))
  const sortHref = (next: SortState<SortKey>) => pageHref(values, 1, next)
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE

  const [settingRes, profilesRes, areasRes] = await Promise.all([
    supabase.from("app_settings").select("value").eq("key", "ticket_overdue_days").maybeSingle(),
    supabase.from("profiles").select("id, full_name, sales_agent_code, role").order("full_name"),
    supabase.from("areas").select("id, name").order("sort_order").order("name"),
  ])
  const overdueDays = Math.max(1, Number.parseInt(settingRes.data?.value ?? "", 10) || 3)
  const profiles = profilesRes.data ?? []
  const nameById = new Map(profiles.map((p) => [p.id, p.full_name]))
  const areaById = new Map((areasRes.data ?? []).map((a) => [a.id, a.name]))

  let query = supabase
    .from("tickets")
    .select(
      `id, status, created_at, resolved_at, reopen_count, reported_by_customer, ${ESCALATION_TICKET_COLUMNS}, field_sale:field_sales!inner(id, sales_id, area_id, ${ESCALATION_SALE_COLUMNS})` as const,
      { count: "exact" }
    )
    .order(SORT_COLUMNS[sort.key], { ascending: sort.dir === "asc" })
    .order("id", { ascending: sort.dir === "asc" })
    .range(from, from + PAGE_SIZE - 1)

  if (values.status === "") query = query.neq("status", "selesai")
  else if (values.status !== "semua" && isTicketStatus(values.status)) query = query.eq("status", values.status)
  if (values.kategori && isTicketCategory(values.kategori)) query = query.eq("category", values.kategori)
  if (values.area) query = query.eq("field_sale.area_id", Number(values.area))
  if (values.sales) query = query.eq("field_sale.sales_id", values.sales)
  if (values.q) query = query.ilike("field_sale.customer_name", `%${values.q}%`)
  if (values.lama === "terlambat") {
    query = query.neq("status", "selesai").lt("created_at", ticketOverdueCutoff(overdueDays))
  }

  const { data, count, error } = await query
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data keluhan gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtered = Object.values(values).some(Boolean)
  const rows = data.map((t) => {
    const days = ticketAgeDays(t.created_at, t.resolved_at)
    return { ...t, days, overdue: t.status !== "selesai" && days > overdueDays }
  })
  const escalation: Record<number, EscalationData> = Object.fromEntries(
    data.map((t) => [t.id, toEscalationData(t, t.field_sale)])
  )

  return (
    <>
      <TicketFilters
        values={values}
        sort={sort}
        defaultSort={defaultSort(values)}
        overdueDays={overdueDays}
        statuses={[
          { value: "", label: "Terbuka" },
          ...TICKET_STATUSES.map((s) => ({ value: s, label: TICKET_STATUS_LABEL[s] })),
          { value: "semua", label: "Semua status" },
        ]}
        categories={[
          { value: "", label: "Semua jenis" },
          ...TICKET_CATEGORIES.map((c) => ({ value: c, label: TICKET_CATEGORY_LABEL[c] })),
        ]}
        areas={[
          { value: "", label: "Semua area" },
          ...(areasRes.data ?? []).map((a) => ({ value: String(a.id), label: a.name })),
        ]}
        sales={[
          { value: "", label: "Semua sales" },
          ...profiles
            .filter((p) => p.role === "sales")
            .map((p) => ({
              value: p.id,
              label: p.sales_agent_code ? `${p.full_name} · ${p.sales_agent_code}` : p.full_name,
            })),
        ]}
      />

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0
          ? filtered
            ? "Tidak ada keluhan yang cocok dengan filter."
            : "Tidak ada keluhan terbuka."
          : `${formatNumber(total)} keluhan${filtered ? " cocok dengan filter" : " terbuka"} · halaman ${page} dari ${pages}. Merah = terbuka lebih dari ${overdueDays} hari.`}
      </p>

      {rows.length > 0 ? (
        <EscalationProvider key={rows.map((t) => t.id).join(",")} ids={rows.map((t) => t.id)} data={escalation}>
          <EscalationToolbar />
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-12">
                    <SelectAllCheck />
                  </TableHead>
                  <SortHead label="No" sortKey="no" sort={sort} href={sortHref} firstDir="desc" />
                  <TableHead>Pelanggan</TableHead>
                  <SortHead label="Jenis" sortKey="jenis" sort={sort} href={sortHref} />
                  <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
                  <TableHead>Sales</TableHead>
                  <TableHead>Area</TableHead>
                  <SortHead label="Dibuat" sortKey="dibuat" sort={sort} href={sortHref} firstDir="desc" />
                  <TableHead>Lama</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((t) => (
                  <TableRow key={t.id} className={t.overdue ? "relative bg-danger/40" : "relative"}>
                    <TableCell>
                      <RowCheck id={t.id} label={`keluhan #${t.id} ${t.field_sale.customer_name}`} />
                    </TableCell>
                    <TableCell className="font-mono text-muted-foreground tabular-nums">#{t.id}</TableCell>
                    <TableCell className="max-w-72 font-medium">
                      <Link
                        href={`/admin/keluhan/${t.id}`}
                        className="outline-none after:absolute after:inset-0 focus-visible:underline"
                      >
                        {t.field_sale.customer_name}
                      </Link>
                      <span className="block truncate text-[13px] font-normal text-muted-foreground">
                        {t.description}
                      </span>
                    </TableCell>
                    <TableCell>{TICKET_CATEGORY_LABEL[t.category]}</TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={TICKET_STATUS_VARIANT[t.status]}>{TICKET_STATUS_LABEL[t.status]}</Badge>
                        {t.reported_by_customer ? <Badge variant="tint">Dari pelanggan</Badge> : null}
                        {t.reopen_count > 0 ? (
                          <span className="text-[13px] text-muted-foreground tabular-nums">
                            dibuka lagi {t.reopen_count}×
                          </span>
                        ) : null}
                      </span>
                    </TableCell>
                    <TableCell>{(t.field_sale.sales_id && nameById.get(t.field_sale.sales_id)) ?? "-"}</TableCell>
                    <TableCell>{(t.field_sale.area_id && areaById.get(t.field_sale.area_id)) ?? "-"}</TableCell>
                    <TableCell className="text-muted-foreground tabular-nums">{formatDate(t.created_at)}</TableCell>
                    <TableCell>
                      <AgeCell days={t.days} overdue={t.overdue} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {rows.map((t) => (
              <li key={t.id} className="flex items-center gap-3">
                <RowCheck id={t.id} label={`keluhan #${t.id} ${t.field_sale.customer_name}`} />
                <Link
                  href={`/admin/keluhan/${t.id}`}
                  className={
                    "flex min-w-0 flex-1 items-center gap-3 rounded-3xl border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30 " +
                    (t.overdue ? "border-danger-foreground/40" : "border-border")
                  }
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="font-medium text-ink">
                      {t.field_sale.customer_name}{" "}
                      <span className="font-mono text-[13px] font-normal text-muted-foreground">#{t.id}</span>
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <Badge variant={TICKET_STATUS_VARIANT[t.status]}>{TICKET_STATUS_LABEL[t.status]}</Badge>
                      <Badge variant="neutral">{TICKET_CATEGORY_LABEL[t.category]}</Badge>
                      {t.reported_by_customer ? <Badge variant="tint">Dari pelanggan</Badge> : null}
                    </span>
                    <span className="text-[13px] text-muted-foreground">
                      {(t.field_sale.sales_id && nameById.get(t.field_sale.sales_id)) ?? "-"} ·{" "}
                      <AgeCell days={t.days} overdue={t.overdue} />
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
                <Button
                  variant="outline"
                  render={<Link href={pageHref(values, page - 1, sort)} />}
                  nativeButton={false}
                >
                  <ChevronLeft /> Sebelumnya
                </Button>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted-foreground tabular-nums">
                {page} / {pages}
              </span>
              {page < pages ? (
                <Button
                  variant="outline"
                  render={<Link href={pageHref(values, page + 1, sort)} />}
                  nativeButton={false}
                >
                  Berikutnya <ChevronRight />
                </Button>
              ) : (
                <span />
              )}
            </nav>
          ) : null}
        </EscalationProvider>
      ) : null}
    </>
  )
}

export default function AdminKeluhanPage({ searchParams }: PageProps<"/admin/keluhan">) {
  return (
    <>
      <PageHeader
        title="Keluhan"
        description="Tiket keluhan WiFi pelanggan. Tiket selesai setelah pelanggan mengonfirmasi WiFi sudah bisa lewat follow-up."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-3xl" />
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <TicketTable searchParams={searchParams} />
      </Suspense>
    </>
  )
}
