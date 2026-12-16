import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft, ChevronRight, ImageIcon } from "lucide-react"
import { cn } from "cn"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatDateTime, formatNumber, todayWib } from "@/lib/format"
import {
  FOLLOWUP_RESULT_LABEL,
  PICKUP_STATUS_LABEL,
  PICKUP_STATUS_VARIANT,
  type FollowupResult,
  type PickupStatus,
} from "@/lib/customer"
import { PHOTO_BUCKET } from "@/lib/photo"
import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortHead } from "@/components/table/sort-head"
import { parseSort, setSortParams, type SortState } from "@/lib/sort"
import { PickupActions } from "./_components/pickup-actions"

export const metadata: Metadata = { title: "Penarikan" }

const PAGE_SIZE = 25
const ACTIVE: PickupStatus[] = ["perlu_ditarik", "dijadwalkan"]
const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Aktif" },
  { value: "perlu_ditarik", label: "Perlu ditarik" },
  { value: "dijadwalkan", label: "Dijadwalkan" },
  { value: "ditarik", label: "Ditarik" },
  { value: "gagal", label: "Gagal" },
  { value: "batal", label: "Batal" },
  { value: "semua", label: "Semua" },
]

type SearchParams = Record<string, string | string[] | undefined>
type Tawar = { status: "terjadwal" | "selesai"; result: FollowupResult | null }

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

const SORT_COLUMNS = {
  status: "status",
  jadwal: "scheduled_at",
  dibuat: "created_at",
} as const
type SortKey = keyof typeof SORT_COLUMNS
const SORT_KEYS = Object.keys(SORT_COLUMNS) as SortKey[]

// Penarikan aktif: paling lama dulu. Lainnya: terbaru dulu.
function defaultSort(status: string): SortState<SortKey> {
  return { key: "dibuat", dir: status === "" ? "asc" : "desc" }
}

function href(status: string, page = 1, sort: SortState = defaultSort(status)) {
  const p = new URLSearchParams()
  if (status) p.set("status", status)
  setSortParams(p, sort, defaultSort(status))
  if (page > 1) p.set("page", String(page))
  const s = p.toString()
  return s ? `/admin/penarikan?${s}` : "/admin/penarikan"
}

function TawarCell({ tawar }: { tawar: Tawar | undefined }) {
  if (!tawar) return <span className="text-muted-foreground">-</span>
  if (tawar.status === "terjadwal") return <Badge variant="warning">Belum dicatat</Badge>
  return <span className="text-sm text-ink">{tawar.result ? FOLLOWUP_RESULT_LABEL[tawar.result] : "Ditutup"}</span>
}

// F-49 – F-53: daftar penarikan modem sewa
async function PickupTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()
  const today = todayWib()

  const statusParam = one(sp.status)
  const status = FILTERS.some((f) => f.value === statusParam) ? statusParam : ""
  const page = Math.max(1, Number.parseInt(one(sp.page), 10) || 1)
  const from = (page - 1) * PAGE_SIZE
  const sort = parseSort(sp, SORT_KEYS, defaultSort(status))
  const sortHref = (next: SortState<SortKey>) => href(status, 1, next)

  let query = supabase
    .from("device_pickups")
    .select(
      "id, status, reason, note, scheduled_at, picked_at, hold_until, created_at, photo_path, assigned_to, assignee:profiles!device_pickups_assigned_to_fkey(full_name), device:devices!device_pickups_device_id_fkey(serial_number, status), field_sale:field_sales!device_pickups_field_sale_id_fkey(id, customer_name, address, village, area:areas(name), sales:profiles!field_sales_sales_id_fkey(full_name))",
      { count: "exact" }
    )
    .order(SORT_COLUMNS[sort.key], { ascending: sort.dir === "asc", nullsFirst: false })
    .order("id", { ascending: sort.dir === "asc" })
    .range(from, from + PAGE_SIZE - 1)
  if (status === "") query = query.in("status", ACTIVE)
  else if (status !== "semua") query = query.eq("status", status as PickupStatus)

  const [{ data, count, error }, petugasRes] = await Promise.all([
    query,
    supabase
      .from("profiles")
      .select("id, full_name, sales_agent_code")
      .eq("role", "sales")
      .eq("is_active", true)
      .order("full_name"),
  ])
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data penarikan gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const ids = data.map((p) => p.id)
  const photoPaths = data.flatMap((p) => (p.photo_path ? [p.photo_path] : []))
  const [tawarRes, signedRes] = await Promise.all([
    ids.length
      ? supabase
          .from("followups")
          .select("pickup_id, status, result, id")
          .in("pickup_id", ids)
          .eq("type", "tawar_perpanjangan")
          .order("id", { ascending: false })
      : Promise.resolve({ data: [] }),
    photoPaths.length
      ? supabase.storage.from(PHOTO_BUCKET).createSignedUrls(photoPaths, 600)
      : Promise.resolve({ data: [] }),
  ])
  // Follow-up tawar terbaru per penarikan
  const tawar = new Map<number, Tawar>()
  for (const f of tawarRes.data ?? []) {
    if (f.pickup_id != null && !tawar.has(f.pickup_id)) tawar.set(f.pickup_id, { status: f.status, result: f.result })
  }
  const urls = new Map<string, string>()
  for (const s of signedRes.data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl)
  const petugas = (petugasRes.data ?? []).map((p) => ({
    value: p.id,
    label: p.sales_agent_code ? `${p.full_name} · ${p.sales_agent_code}` : p.full_name,
  }))

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const rows = data.map((p) => {
    const fs = p.field_sale
    const t = tawar.get(p.id)
    return {
      ...p,
      customer: fs.customer_name,
      address: [fs.address, fs.village, fs.area?.name].filter(Boolean).join(", "),
      owner: fs.sales?.full_name ?? "-",
      tawarInfo: t,
      tawarOpen: t?.status === "terjadwal",
      late: p.status === "dijadwalkan" && !!p.scheduled_at && p.scheduled_at < today,
      photoUrl: p.photo_path ? urls.get(p.photo_path) : undefined,
      needsInspect: p.status === "ditarik" && p.device.status === "retur_pelanggan",
    }
  })

  const statusCell = (r: (typeof rows)[number]) => (
    <span className="flex flex-col items-start gap-1">
      <Badge variant={PICKUP_STATUS_VARIANT[r.status]}>{PICKUP_STATUS_LABEL[r.status]}</Badge>
      {r.status === "batal" && r.hold_until ? (
        <span className="text-[13px] text-muted-foreground tabular-nums">ditahan s/d {formatDate(r.hold_until)}</span>
      ) : null}
      {r.status === "ditarik" && r.picked_at ? (
        <span className="text-[13px] text-muted-foreground tabular-nums">{formatDateTime(r.picked_at)}</span>
      ) : null}
    </span>
  )
  const scheduleCell = (r: (typeof rows)[number]) =>
    r.assignee ? (
      <span className="flex flex-col">
        <span className="text-ink">{r.assignee.full_name}</span>
        {r.scheduled_at ? (
          <span className={cn("text-[13px] tabular-nums", r.late ? "text-danger-foreground" : "text-muted-foreground")}>
            {formatDate(r.scheduled_at)}
            {r.late ? " · lewat jadwal" : ""}
          </span>
        ) : null}
      </span>
    ) : (
      <span className="text-muted-foreground">Belum ditugaskan</span>
    )
  const actions = (r: (typeof rows)[number]) => (
    <div className="flex flex-wrap items-center gap-1.5">
      <PickupActions
        id={r.id}
        status={r.status}
        customerName={r.customer}
        petugas={petugas}
        assignedTo={r.assigned_to}
        scheduledAt={r.scheduled_at}
        today={today}
        tawarOpen={r.tawarOpen}
      />
      {r.photoUrl ? (
        <Button
          size="sm"
          variant="ghost"
          render={<a href={r.photoUrl} target="_blank" rel="noopener noreferrer" />}
          nativeButton={false}
        >
          <ImageIcon /> Foto
        </Button>
      ) : null}
      {r.needsInspect ? (
        <Button
          size="sm"
          variant="outline"
          render={<Link href={`/admin/modem/${encodeURIComponent(r.device.serial_number)}`} />}
          nativeButton={false}
        >
          Cek fisik
        </Button>
      ) : null}
    </div>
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
          ? status === ""
            ? "Tidak ada penarikan aktif. Cek harian membuat penarikan otomatis untuk modem sewa yang layanannya berhenti; penarikan manual dibuat dari detail pelanggan."
            : "Tidak ada penarikan dengan status ini."
          : `${formatNumber(total)} penarikan · halaman ${page} dari ${pages}`}
      </p>

      {rows.length > 0 ? (
        <>
          <div className="hidden overflow-hidden rounded-3xl border border-border bg-card lg:block">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="Pelanggan (dibuat)" sortKey="dibuat" sort={sort} href={sortHref} firstDir="desc" />
                  <TableHead>SN</TableHead>
                  <SortHead label="Status" sortKey="status" sort={sort} href={sortHref} />
                  <TableHead>Tawar perpanjangan</TableHead>
                  <SortHead label="Petugas & jadwal" sortKey="jadwal" sort={sort} href={sortHref} />
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id} className={r.late ? "bg-danger/40" : undefined}>
                    <TableCell className="max-w-80">
                      <Link
                        href={`/admin/pelanggan/${r.field_sale.id}`}
                        className="font-medium text-ink outline-none hover:underline focus-visible:underline"
                      >
                        {r.customer}
                      </Link>
                      <span className="block truncate text-[13px] text-muted-foreground">{r.address}</span>
                      <span className="block truncate text-[13px] text-muted-foreground">
                        Sales {r.owner} · {r.reason}
                      </span>
                      {r.note ? (
                        <span className="block text-[13px] text-muted-foreground" title={r.note}>
                          <span className="line-clamp-2">{r.note}</span>
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{r.device.serial_number}</TableCell>
                    <TableCell>{statusCell(r)}</TableCell>
                    <TableCell>
                      <TawarCell tawar={r.tawarInfo} />
                    </TableCell>
                    <TableCell>{scheduleCell(r)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end">{actions(r)}</div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="flex flex-col gap-3 lg:hidden">
            {rows.map((r) => (
              <li
                key={r.id}
                className={cn(
                  "flex flex-col gap-3 rounded-3xl border bg-card p-5",
                  r.late ? "border-danger-foreground/40" : "border-border"
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <Link
                    href={`/admin/pelanggan/${r.field_sale.id}`}
                    className="font-medium text-ink outline-none hover:underline focus-visible:underline"
                  >
                    {r.customer}
                  </Link>
                  {statusCell(r)}
                </div>
                <span className="text-[13px] text-muted-foreground">
                  {r.address}
                  <br />
                  <span className="font-mono">{r.device.serial_number}</span> · Sales {r.owner}
                </span>
                <span className="text-sm text-ink">{r.reason}</span>
                {r.note ? <span className="text-[13px] text-muted-foreground">{r.note}</span> : null}
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="flex flex-col gap-1">
                    <span className="text-[13px] text-muted-foreground">Tawar perpanjangan</span>
                    <TawarCell tawar={r.tawarInfo} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-[13px] text-muted-foreground">Petugas</span>
                    {scheduleCell(r)}
                  </div>
                </div>
                {actions(r)}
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

export default function AdminPenarikanPage({ searchParams }: PageProps<"/admin/penarikan">) {
  return (
    <>
      <PageHeader
        title="Penarikan"
        description="Modem sewa yang layanannya berhenti. Sales menawarkan perpanjangan dulu; kalau tidak diperpanjang, jadwalkan petugas untuk menarik modem."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-10 w-full max-w-xl rounded-full" />
            <Skeleton className="h-96 w-full rounded-3xl" />
          </div>
        }
      >
        <PickupTable searchParams={searchParams} />
      </Suspense>
    </>
  )
}
