import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight, MessageSquareWarning } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatNumber } from "@/lib/format"
import { MAP_STATUS_LABEL, MAP_STATUS_VARIANT, MAP_STATUSES, isMapStatus } from "@/lib/customer"
import { INCOMPLETE_LABEL, NO_SALES_LABEL, OWNERSHIP_LABEL } from "@/lib/sale"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortHead } from "@/components/table/sort-head"
import { parseSort, setSortParams, type SortState } from "@/lib/sort"
import { CustomerFilters, type CustomerFilterValues } from "./_components/customer-filters"

export const metadata: Metadata = { title: "Pelanggan" }

const PAGE_SIZE = 25

type SearchParams = Record<string, string | string[] | undefined>

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

// Huruf, angka, spasi, tanda hubung, apostrof. Mencegah karakter khusus PostgREST masuk ke .or()
function sanitizeSearch(q: string): string {
  return q
    .replace(/[^\p{L}\p{N} '-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60)
}

const SORT_COLUMNS = {
  pelanggan: "customer_name",
  sn: "serial_number",
  status: "map_status",
  dipasang: "sold_at",
} as const
type SortKey = keyof typeof SORT_COLUMNS
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[]
const DEFAULT_SORT: SortState<SortKey> = { key: "dipasang", dir: "desc" }

function pageHref(v: CustomerFilterValues, page: number, sort: SortState = DEFAULT_SORT) {
  const p = new URLSearchParams()
  for (const [k, val] of Object.entries(v)) if (val) p.set(k, val)
  setSortParams(p, sort, DEFAULT_SORT)
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/pelanggan?${s}` : "/admin/pelanggan"
}

const UUID = /^[0-9a-f-]{36}$/i

async function CustomerTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const values: CustomerFilterValues = {
    q: sanitizeSearch(one(sp.q)),
    // "none" = pelanggan lama yang belum punya sales
    sales: UUID.test(one(sp.sales)) || one(sp.sales) === "none" ? one(sp.sales) : "",
    area: /^\d+$/.test(one(sp.area)) ? one(sp.area) : "",
    asm: /^\d+$/.test(one(sp.asm)) ? one(sp.asm) : "",
    status: isMapStatus(one(sp.status)) ? one(sp.status) : "",
  }
  const sort = parseSort(sp, SORT_KEYS, DEFAULT_SORT)
  const sortHref = (next: SortState<SortKey>) => pageHref(values, 1, next)
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE

  const [profilesRes, areasRes, asmsRes] = await Promise.all([
    supabase.from("profiles").select("id, full_name, sales_agent_code, asm_id, role").order("full_name"),
    supabase.from("areas").select("id, name").order("sort_order").order("name"),
    supabase.from("asms").select("id, asm_code, asm_name").order("asm_name"),
  ])
  const profiles = profilesRes.data ?? []
  const nameById = new Map(profiles.map((p) => [p.id, p.full_name]))
  const areaById = new Map((areasRes.data ?? []).map((a) => [a.id, a.name]))

  let query = supabase
    .from("v_customer_status")
    .select(
      "field_sale_id, customer_name, serial_number, sales_id, area_id, map_status, open_tickets, sold_at, ownership_type, incomplete",
      {
        count: "exact",
      }
    )
    .order(SORT_COLUMNS[sort.key], { ascending: sort.dir === "asc", nullsFirst: false })
    .order("field_sale_id", { ascending: sort.dir === "asc" })
    .range(from, from + PAGE_SIZE - 1)

  if (values.q) {
    const like = `%${values.q}%`
    query = query.or(`customer_name.ilike.${like},serial_number.ilike.${like},fab_no.ilike.${like}`)
  }
  if (values.sales === "none") query = query.is("sales_id", null)
  else if (values.sales) query = query.eq("sales_id", values.sales)
  if (values.area) query = query.eq("area_id", Number(values.area))
  if (values.status) query = query.eq("map_status", values.status)
  if (values.asm) {
    const ids = profiles.filter((p) => String(p.asm_id ?? "") === values.asm).map((p) => p.id)
    query = query.in("sales_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"])
  }

  const { data, count, error } = await query
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data pelanggan gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const filtered = Object.values(values).some(Boolean)

  return (
    <>
      <CustomerFilters
        values={values}
        sort={sort}
        defaultSort={DEFAULT_SORT}
        sales={[
          { value: "", label: "Semua sales" },
          { value: "none", label: NO_SALES_LABEL },
          ...profiles
            .filter((p) => p.role === "sales")
            .map((p) => ({
              value: p.id,
              label: p.sales_agent_code ? `${p.full_name} · ${p.sales_agent_code}` : p.full_name,
            })),
        ]}
        areas={[
          { value: "", label: "Semua area" },
          ...(areasRes.data ?? []).map((a) => ({ value: String(a.id), label: a.name })),
        ]}
        asms={[
          { value: "", label: "Semua ASM" },
          ...(asmsRes.data ?? []).map((a) => ({ value: String(a.id), label: `${a.asm_code} · ${a.asm_name}` })),
        ]}
        statuses={[
          { value: "", label: "Semua status" },
          ...MAP_STATUSES.map((s) => ({ value: s, label: MAP_STATUS_LABEL[s] })),
        ]}
      />

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {total === 0
          ? filtered
            ? "Tidak ada pelanggan yang cocok dengan filter."
            : "Belum ada pelanggan. Pelanggan muncul setelah sales menjual modem."
          : `${formatNumber(total)} pelanggan${filtered ? " cocok dengan filter" : ""} · halaman ${page} dari ${pages}`}
      </p>

      {data.length > 0 ? (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="Pelanggan" sortKey="pelanggan" sort={sort} href={sortHref} />
                  <SortHead label="SN" sortKey="sn" sort={sort} href={sortHref} />
                  <TableHead>Sales</TableHead>
                  <TableHead>Area</TableHead>
                  <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
                  <SortHead label="Dipasang" sortKey="dipasang" sort={sort} href={sortHref} firstDir="desc" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((c) => {
                  const status = isMapStatus(c.map_status) ? c.map_status : "menunggu"
                  return (
                    <TableRow key={c.field_sale_id} className="relative">
                      <TableCell className="font-medium">
                        <Link
                          href={`/admin/pelanggan/${c.field_sale_id}`}
                          className="outline-none after:absolute after:inset-0 focus-visible:underline"
                        >
                          {c.customer_name}
                        </Link>
                        <span className="block text-[13px] font-normal text-muted-foreground">
                          {c.ownership_type ? OWNERSHIP_LABEL[c.ownership_type] : null}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono tabular-nums">{c.serial_number}</TableCell>
                      <TableCell>
                        {c.sales_id ? (
                          (nameById.get(c.sales_id) ?? "-")
                        ) : (
                          <span className="text-muted-foreground">{NO_SALES_LABEL}</span>
                        )}
                      </TableCell>
                      <TableCell>{(c.area_id && areaById.get(c.area_id)) ?? "-"}</TableCell>
                      <TableCell>
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={MAP_STATUS_VARIANT[status]}>{MAP_STATUS_LABEL[status]}</Badge>
                          {c.incomplete ? <Badge variant="warning">{INCOMPLETE_LABEL}</Badge> : null}
                          {c.open_tickets ? (
                            <Badge variant="danger">
                              <MessageSquareWarning /> {c.open_tickets} keluhan
                            </Badge>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">{formatDate(c.sold_at)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 md:hidden">
            {data.map((c) => {
              const status = isMapStatus(c.map_status) ? c.map_status : "menunggu"
              return (
                <li key={c.field_sale_id}>
                  <Link
                    href={`/admin/pelanggan/${c.field_sale_id}`}
                    className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <span className="font-medium text-ink">{c.customer_name}</span>
                      <span className="flex flex-wrap gap-1.5">
                        <Badge variant={MAP_STATUS_VARIANT[status]}>{MAP_STATUS_LABEL[status]}</Badge>
                        {c.incomplete ? <Badge variant="warning">{INCOMPLETE_LABEL}</Badge> : null}
                        {c.open_tickets ? <Badge variant="danger">{c.open_tickets} keluhan</Badge> : null}
                      </span>
                      <span className="text-[13px] text-muted-foreground">
                        <span className="font-mono">{c.serial_number}</span> ·{" "}
                        {c.sales_id ? (nameById.get(c.sales_id) ?? "-") : NO_SALES_LABEL} · {formatDate(c.sold_at)}
                      </span>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              )
            })}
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
        </>
      ) : null}
    </>
  )
}

export default function AdminPelangganPage({ searchParams }: PageProps<"/admin/pelanggan">) {
  return (
    <>
      <PageHeader
        title="Pelanggan"
        description="Semua pelanggan aktif: status langganan, keluhan terbuka, dan sales pemilik. Buka pelanggan untuk riwayat dan pindah sales."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-3xl" />
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <CustomerTable searchParams={searchParams} />
      </Suspense>
    </>
  )
}
