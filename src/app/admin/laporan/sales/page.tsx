import type { Metadata } from "next"
import Form from "next/form"
import Link from "next/link"
import { Suspense } from "react"
import { cn } from "cn"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatNumber, todayWib } from "@/lib/format"
import { periodFromParam, periodLabel } from "@/lib/performance"
import { loadAreaStock } from "@/lib/area-stock"
import { daysAgoIso, daysSince, fetchAll, periodBounds } from "@/lib/report-range"
import { PageHeader } from "@/components/page-header"
import { ReportTabs } from "@/components/admin/report-tabs"
import { InfoHint } from "@/components/info-hint"
import { SelectField } from "@/components/form/select-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortHead, SortInputs } from "@/components/table/sort-head"
import { compareValues, parseSort, setSortParams, type SortState } from "@/lib/sort"
import {
  SalesExport,
  type SalesCounts,
  type SalesRow,
  type SalesSection,
  type StaleRow,
} from "./_components/sales-export"

export const metadata: Metadata = { title: "Laporan per sales" }

type SearchParams = Record<string, string | string[] | undefined>
type Group = "" | "area" | "asm"
const GROUP_LABEL: Record<Exclude<Group, "">, string> = { area: "Area", asm: "ASM" }
const ZERO: SalesCounts = { held: 0, sold: 0, notActive: 0, aktif: 0, suspended: 0, menunggu: 0 }
const KEYS = Object.keys(ZERO) as (keyof SalesCounts)[]

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

function sum(rows: SalesCounts[]): SalesCounts {
  const out = { ...ZERO }
  for (const r of rows) for (const k of KEYS) out[k] += r[k]
  return out
}

function NumCells({ c, strong = false }: { c: SalesCounts; strong?: boolean }) {
  const cls = cn("text-right tabular-nums", strong && "font-semibold text-ink")
  return (
    <>
      <TableCell className={cls}>{formatNumber(c.held)}</TableCell>
      <TableCell className={cls}>{formatNumber(c.sold)}</TableCell>
      <TableCell className={cn(cls, c.notActive > 0 && !strong && "font-medium text-warning-foreground")}>
        {formatNumber(c.notActive)}
      </TableCell>
      <TableCell className={cls}>{formatNumber(c.aktif)}</TableCell>
      <TableCell className={cn(cls, c.suspended > 0 && !strong && "font-medium text-danger-foreground")}>
        {formatNumber(c.suspended)}
      </TableCell>
      <TableCell className={cls}>{formatNumber(c.menunggu)}</TableCell>
    </>
  )
}

// Urutan tabel per sales (urut/arah) dan tabel umur stok (urut2/arah2)
const SALES_SORT_KEYS = ["sales", "held", "sold", "notActive", "aktif", "suspended", "menunggu"] as const
type SalesSortKey = (typeof SALES_SORT_KEYS)[number]
const SALES_DEFAULT: SortState<SalesSortKey> = { key: "sales", dir: "asc" }
const STALE_SORT_KEYS = ["sn", "pemegang", "umur"] as const
type StaleSortKey = (typeof STALE_SORT_KEYS)[number]
const STALE_DEFAULT: SortState<StaleSortKey> = { key: "umur", dir: "desc" }
const STALE_NAMES = { key: "urut2", dir: "arah2" }

// F-33 – F-35: tabel per sales (dikelompokkan per area / ASM), umur stok, ekspor Excel
async function SalesReport({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()
  // createClient() sudah memanggil io(): aman membaca jam di bawah ini
  const currentPeriod = `${todayWib().slice(0, 7)}-01`
  const period = periodFromParam(one(sp.periode)) ?? currentPeriod
  const groupParam = one(sp.kelompok)
  const group: Group = groupParam === "area" || groupParam === "asm" ? groupParam : ""
  const salesSort = parseSort(sp, SALES_SORT_KEYS, SALES_DEFAULT)
  const staleSort = parseSort(sp, STALE_SORT_KEYS, STALE_DEFAULT, STALE_NAMES)
  const hrefWith = (sales: SortState, stale: SortState) => {
    const p = new URLSearchParams()
    if (one(sp.periode)) p.set("periode", one(sp.periode))
    if (group) p.set("kelompok", group)
    setSortParams(p, sales, SALES_DEFAULT)
    setSortParams(p, stale, STALE_DEFAULT, STALE_NAMES)
    const s = p.toString()
    return s ? `/admin/laporan/sales?${s}` : "/admin/laporan/sales"
  }
  const salesHref = (next: SortState<SalesSortKey>) => hrefWith(next, staleSort)
  const staleHref = (next: SortState<StaleSortKey>) => `${hrefWith(salesSort, next)}#umur-stok`
  const { from, to } = periodBounds(period)

  const staleSetting = await supabase.from("app_settings").select("value").eq("key", "stale_device_days").maybeSingle()
  const staleDays = Math.max(1, Number.parseInt(staleSetting.data?.value ?? "", 10) || 7)
  const staleCutoff = daysAgoIso(staleDays)

  const [summaryRes, profilesRes, areasRes, asmsRes, soldRes, statusRes, staleRes, areaStock] = await Promise.all([
    supabase.from("v_sales_summary").select("sales_id, full_name, sales_agent_code, area_id, asm_id, modem_dipegang"),
    supabase.from("profiles").select("id, is_active").eq("role", "sales"),
    supabase.from("areas").select("id, name, sort_order"),
    supabase.from("asms").select("id, asm_name"),
    fetchAll((a, b) =>
      supabase
        .from("field_sales")
        .select("sales_id, match_status")
        .eq("sale_status", "aktif")
        .gte("sold_at", from)
        .lt("sold_at", to)
        .order("id")
        .range(a, b)
    ),
    fetchAll((a, b) =>
      supabase.from("v_customer_status").select("sales_id, map_status").order("field_sale_id").range(a, b)
    ),
    fetchAll((a, b) =>
      supabase
        .from("v_stale_devices")
        .select("serial_number, holder_name, dibawa_sejak")
        .lt("dibawa_sejak", staleCutoff)
        .order("dibawa_sejak")
        .order("id")
        .range(a, b)
    ),
    loadAreaStock(supabase, staleCutoff),
  ])

  if (summaryRes.error || soldRes.error || statusRes.error || staleRes.error || areaStock.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Laporan gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const activeById = new Map((profilesRes.data ?? []).map((p) => [p.id, p.is_active]))
  const areaById = new Map((areasRes.data ?? []).map((a) => [a.id, a]))
  const asmById = new Map((asmsRes.data ?? []).map((a) => [a.id, a.asm_name]))

  const counts = new Map<string, SalesCounts>()
  const bump = (id: string, k: keyof SalesCounts) => {
    const c = counts.get(id) ?? { ...ZERO }
    c[k] += 1
    counts.set(id, c)
  }
  for (const s of soldRes.data) {
    // Pelanggan lama tanpa sales tidak masuk laporan per sales
    if (!s.sales_id) continue
    bump(s.sales_id, "sold")
    if (s.match_status === "menunggu") bump(s.sales_id, "notActive")
  }
  for (const s of statusRes.data) {
    if (!s.sales_id) continue
    if (s.map_status === "aktif") bump(s.sales_id, "aktif")
    else if (s.map_status === "menunggu") bump(s.sales_id, "menunggu")
    // Suspended, Dismantle, dan Tidak bayar
    else bump(s.sales_id, "suspended")
  }

  type Row = SalesRow & { areaId: number | null; asmId: number | null }
  const rows: Row[] = []
  for (const p of summaryRes.data) {
    if (!p.sales_id) continue
    const c = { ...(counts.get(p.sales_id) ?? ZERO), held: p.modem_dipegang ?? 0 }
    // Sales nonaktif hanya tampil kalau masih punya angka
    if (activeById.get(p.sales_id) === false && KEYS.every((k) => c[k] === 0)) continue
    rows.push({
      ...c,
      name: p.full_name ?? "-",
      code: p.sales_agent_code,
      area: p.area_id != null ? (areaById.get(p.area_id)?.name ?? "-") : "-",
      asm: p.asm_id != null ? (asmById.get(p.asm_id) ?? "-") : "-",
      areaId: p.area_id,
      asmId: p.asm_id,
    })
  }
  rows.sort(
    (a, b) =>
      (salesSort.key === "sales"
        ? compareValues(a.name, b.name, salesSort.dir)
        : compareValues(a[salesSort.key], b[salesSort.key], salesSort.dir)) || a.name.localeCompare(b.name, "id")
  )

  let sections: SalesSection[]
  if (group === "") {
    sections = [{ name: null, rows, subtotal: sum(rows) }]
  } else {
    const byKey = new Map<number | null, Row[]>()
    for (const r of rows) {
      const k = group === "area" ? r.areaId : r.asmId
      byKey.set(k, [...(byKey.get(k) ?? []), r])
    }
    const keyName = (k: number | null) =>
      k == null ? null : group === "area" ? (areaById.get(k)?.name ?? null) : (asmById.get(k) ?? null)
    const keyOrder = (k: number | null) => (group === "area" && k != null ? (areaById.get(k)?.sort_order ?? 0) : 0)
    sections = [...byKey.entries()]
      .sort(([a], [b]) => {
        if (a == null) return 1
        if (b == null) return -1
        return keyOrder(a) - keyOrder(b) || (keyName(a) ?? "").localeCompare(keyName(b) ?? "", "id")
      })
      .map(([k, rs]) => ({ name: keyName(k), rows: rs, subtotal: sum(rs) }))
  }
  const total = sum(rows)
  // Kirim ke client tanpa kolom bantu
  const exportSections: SalesSection[] = sections.map((s) => ({
    ...s,
    rows: s.rows.map(({ name, code, area, asm, ...c }) => ({
      name,
      code,
      area,
      asm,
      held: c.held,
      sold: c.sold,
      notActive: c.notActive,
      aktif: c.aktif,
      suspended: c.suspended,
      menunggu: c.menunggu,
    })),
  }))

  const stale: StaleRow[] = staleRes.data.map((d) => ({
    sn: d.serial_number ?? "-",
    holder: d.holder_name ?? "-",
    since: formatDate(d.dibawa_sejak),
    days: d.dibawa_sejak ? daysSince(d.dibawa_sejak) : 0,
  }))
  const staleValue = { sn: (d: StaleRow) => d.sn, pemegang: (d: StaleRow) => d.holder, umur: (d: StaleRow) => d.days }
  const staleSorted = [...stale].sort(
    (a, b) =>
      compareValues(staleValue[staleSort.key](a), staleValue[staleSort.key](b), staleSort.dir) || b.days - a.days
  )

  const label = periodLabel(period)
  const groupLabel = group ? GROUP_LABEL[group] : null

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Form action="/admin/laporan/sales" className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="ls-periode" className="text-[13px] font-medium text-muted-foreground">
              Periode
            </Label>
            <Input
              id="ls-periode"
              name="periode"
              type="month"
              defaultValue={period.slice(0, 7)}
              key={period}
              max={currentPeriod.slice(0, 7)}
              className="w-48 tabular-nums"
            />
          </div>
          <div className="flex w-48 flex-col gap-2">
            <Label htmlFor="ls-kelompok" className="text-[13px] font-medium text-muted-foreground">
              Kelompokkan
            </Label>
            <SelectField
              id="ls-kelompok"
              name="kelompok"
              key={group}
              options={[
                { value: "", label: "Tanpa kelompok" },
                { value: "area", label: "Per area" },
                { value: "asm", label: "Per ASM" },
              ]}
              defaultValue={group}
              placeholder="Tanpa kelompok"
            />
          </div>
          <SortInputs sort={salesSort} fallback={SALES_DEFAULT} />
          <SortInputs sort={staleSort} fallback={STALE_DEFAULT} names={STALE_NAMES} />
          <Button type="submit" variant="outline">
            Tampilkan
          </Button>
        </Form>
        <SalesExport
          fileSuffix={period.slice(0, 7)}
          periodLabel={label}
          groupLabel={groupLabel}
          sections={exportSections}
          total={total}
          stale={stale}
          staleDays={staleDays}
          areaStock={areaStock.rows.map((r) => ({
            name: r.name,
            gudang: r.gudang,
            dibawa: r.dibawa,
            total: r.total,
            stale: r.stale,
          }))}
          areaTotal={areaStock.total}
        />
      </div>

      <section aria-labelledby="per-sales" className="flex flex-col gap-3">
        <h2 id="per-sales" className="text-lg font-semibold tracking-tight text-ink">
          Per sales · {label}
        </h2>
        {rows.length === 0 ? (
          <p className="rounded-3xl border border-border bg-card p-5 text-muted-foreground">Belum ada akun sales.</p>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="Sales" sortKey="sales" sort={salesSort} href={salesHref} />
                  <TableHead>{group === "asm" ? "Area" : group === "area" ? "ASM" : "Area · ASM"}</TableHead>
                  <SortHead
                    label="Dipegang"
                    sub="keadaan saat ini"
                    sortKey="held"
                    sort={salesSort}
                    href={salesHref}
                    firstDir="desc"
                    align="right"
                    className="text-right"
                  />
                  <SortHead
                    label="Terjual (input sales)"
                    sortKey="sold"
                    sort={salesSort}
                    href={salesHref}
                    firstDir="desc"
                    align="right"
                    className="text-right"
                    extra={
                      <InfoHint label="Terjual (input sales)">
                        Penjualan yang diinput sales di periode ini (tanggal input di aplikasi), tanpa yang dibatalkan.
                        Berbeda dengan <strong>Total ACT</strong> di Laporan Performa, yang memakai tanggal aktivasi
                        dari laporan MyRepublic.
                      </InfoHint>
                    }
                  />
                  <SortHead
                    label="Belum aktif"
                    sortKey="notActive"
                    sort={salesSort}
                    href={salesHref}
                    firstDir="desc"
                    align="right"
                    className="text-right"
                    extra={
                      <InfoHint label="Belum aktif">
                        Terjual di periode ini, tetapi belum cocok dengan laporan MyRepublic (status cocok masih
                        Menunggu).
                      </InfoHint>
                    }
                  />
                  {(
                    [
                      ["aktif", "Aktif"],
                      ["suspended", "Bermasalah"],
                      ["menunggu", "Menunggu cocok"],
                    ] as const
                  ).map(([key, label]) => (
                    <SortHead
                      key={key}
                      label={label}
                      sub="keadaan saat ini"
                      sortKey={key}
                      sort={salesSort}
                      href={salesHref}
                      firstDir="desc"
                      align="right"
                      className="text-right"
                    />
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sections.map((s, i) => (
                  <SectionRows key={s.name ?? `none-${i}`} section={s} group={group} groupLabel={groupLabel} />
                ))}
                <TableRow className="bg-tint hover:bg-tint">
                  <TableCell className="font-semibold text-ink">Total</TableCell>
                  <TableCell />
                  <NumCells c={total} strong />
                </TableRow>
              </TableBody>
            </Table>
          </div>
        )}
      </section>

      <section id="umur-stok" aria-labelledby="umur-stok-title" className="flex scroll-mt-6 flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 id="umur-stok-title" className="text-lg font-semibold tracking-tight text-ink">
            Umur stok
          </h2>
          <p className="text-sm text-muted-foreground">
            Modem dibawa sales lebih dari {staleDays} hari tanpa terjual (keadaan saat ini). Batas hari diatur di
            Master.
          </p>
        </div>
        {stale.length === 0 ? (
          <p className="rounded-3xl border border-border bg-card p-5 text-muted-foreground">
            Tidak ada modem yang tertahan di sales.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortHead label="SN" sortKey="sn" sort={staleSort} href={staleHref} />
                  <SortHead label="Pemegang" sortKey="pemegang" sort={staleSort} href={staleHref} />
                  <TableHead>Dibawa sejak</TableHead>
                  <SortHead
                    label="Umur"
                    sortKey="umur"
                    sort={staleSort}
                    href={staleHref}
                    firstDir="desc"
                    align="right"
                    className="text-right"
                  />
                </TableRow>
              </TableHeader>
              <TableBody>
                {staleSorted.map((d) => (
                  <TableRow key={d.sn}>
                    <TableCell>
                      <Link
                        href={`/admin/modem/${encodeURIComponent(d.sn)}`}
                        className="font-mono text-ink tabular-nums outline-none hover:underline focus-visible:underline"
                      >
                        {d.sn}
                      </Link>
                    </TableCell>
                    <TableCell>{d.holder}</TableCell>
                    <TableCell className="tabular-nums">{d.since}</TableCell>
                    <TableCell className="text-right font-medium text-danger-foreground tabular-nums">
                      {d.days} hari
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </>
  )
}

function SectionRows({
  section,
  group,
  groupLabel,
}: {
  section: SalesSection
  group: Group
  groupLabel: string | null
}) {
  const name = section.name ?? (groupLabel ? `Tanpa ${groupLabel}` : "")
  return (
    <>
      {groupLabel ? (
        <TableRow className="bg-neutral hover:bg-neutral">
          <TableCell colSpan={8} className="font-semibold text-ink">
            {groupLabel}: {name}
          </TableCell>
        </TableRow>
      ) : null}
      {section.rows.map((r) => (
        <TableRow key={`${r.name}-${r.code ?? ""}`}>
          <TableCell>
            <span className="font-medium text-ink">{r.name}</span>
            {r.code ? <span className="block text-[13px] text-muted-foreground tabular-nums">{r.code}</span> : null}
          </TableCell>
          <TableCell className="max-w-64 truncate text-sm text-muted-foreground">
            {group === "asm" ? r.area : group === "area" ? r.asm : `${r.area} · ${r.asm}`}
          </TableCell>
          <NumCells c={r} />
        </TableRow>
      ))}
      {groupLabel ? (
        <TableRow className="hover:bg-transparent">
          <TableCell className="font-medium text-ink">Subtotal {name}</TableCell>
          <TableCell />
          <NumCells c={section.subtotal} strong />
        </TableRow>
      ) : null}
    </>
  )
}

export default function LaporanSalesPage({ searchParams }: PageProps<"/admin/laporan/sales">) {
  return (
    <>
      <div className="flex flex-col gap-4">
        <PageHeader
          title="Laporan per sales"
          description="Modem dipegang, penjualan periode ini, dan status pelanggan per sales. Bisa dikelompokkan per area atau ASM."
        />
        <ReportTabs active="sales" />
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-16 w-full max-w-xl rounded-2xl" />
            <Skeleton className="h-96 w-full rounded-3xl" />
            <Skeleton className="h-48 w-full rounded-3xl" />
          </div>
        }
      >
        <SalesReport searchParams={searchParams} />
      </Suspense>
    </>
  )
}
