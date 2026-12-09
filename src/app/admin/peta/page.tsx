import type { Metadata } from "next"
import Form from "next/form"
import Link from "next/link"
import { Suspense } from "react"
import { Search, X } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatNumber } from "@/lib/format"
import { fetchAll, periodBounds } from "@/lib/report-range"
import { MAP_STATUSES, MAP_STATUS_LABEL, isMapStatus } from "@/lib/customer"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { SelectField } from "@/components/form/select-field"
import { CustomerMap, type MapPoint } from "@/components/customer/customer-map"

export const metadata: Metadata = { title: "Peta" }

// Batas titik sekali muat; di atas ini peta mulai berat di laptop
const LIMIT = 3000
const UUID = /^[0-9a-f-]{36}$/i
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

type SearchParams = Record<string, string | string[] | undefined>
type Values = { area: string; sales: string; bulan: string; status: string; tiket: string }

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

// F-31: semua titik pelanggan aktif dengan warna status, filter area/sales/bulan/status/tiket
async function MapLoader({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const values: Values = {
    area: /^\d+$/.test(one(sp.area)) ? one(sp.area) : "",
    sales: UUID.test(one(sp.sales)) ? one(sp.sales) : "",
    bulan: MONTH.test(one(sp.bulan)) ? one(sp.bulan) : "",
    status: isMapStatus(one(sp.status)) ? one(sp.status) : "",
    tiket: one(sp.tiket) === "1" ? "1" : "",
  }

  const bounds = values.bulan ? periodBounds(`${values.bulan}-01`) : null
  const page = (from: number, to: number) => {
    let query = supabase
      .from("v_customer_status")
      .select("field_sale_id, customer_name, lat, lng, map_status, serial_number, area_id, sales_id, open_tickets")
      .order("field_sale_id")
      .range(from, to)
    if (values.area) query = query.eq("area_id", Number(values.area))
    if (values.sales) query = query.eq("sales_id", values.sales)
    if (values.status) query = query.eq("map_status", values.status)
    if (values.tiket) query = query.gt("open_tickets", 0)
    // sold_at timestamptz, batas bulan dihitung di WIB
    if (bounds) query = query.gte("sold_at", bounds.from).lt("sold_at", bounds.to)
    return query
  }

  const [{ data, error, truncated }, salesRes, areasRes] = await Promise.all([
    fetchAll(page, LIMIT),
    supabase.from("profiles").select("id, full_name, sales_agent_code").eq("role", "sales").order("full_name"),
    supabase.from("areas").select("id, name").order("sort_order").order("name"),
  ])
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data peta gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const salesList = salesRes.data ?? []
  const areas = areasRes.data ?? []
  const salesById = new Map(salesList.map((s) => [s.id, s.full_name]))
  const areaById = new Map(areas.map((a) => [a.id, a.name]))
  const points: MapPoint[] = data.map((r) => ({
    id: r.field_sale_id,
    name: r.customer_name,
    lat: r.lat,
    lng: r.lng,
    status: isMapStatus(r.map_status) ? r.map_status : "menunggu",
    sn: r.serial_number,
    area: r.area_id != null ? (areaById.get(r.area_id) ?? null) : null,
    sales: salesById.get(r.sales_id) ?? null,
    openTickets: r.open_tickets ?? 0,
  }))

  const active = Object.values(values).some(Boolean)
  const field = (id: string, label: string, child: React.ReactNode) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-[13px] font-medium text-muted-foreground">
        {label}
      </Label>
      {child}
    </div>
  )

  return (
    <>
      <Form
        key={Object.values(values).join("|")}
        action="/admin/peta"
        className="grid gap-3 rounded-3xl border border-border bg-card p-5 md:grid-cols-3 md:p-6 xl:grid-cols-[repeat(5,minmax(0,1fr))_auto]"
      >
        {field(
          "m-area",
          "Area",
          <SelectField
            id="m-area"
            name="area"
            options={areas.map((a) => ({ value: String(a.id), label: a.name }))}
            defaultValue={values.area}
            placeholder="Semua area"
          />
        )}
        {field(
          "m-sales",
          "Sales",
          <SelectField
            id="m-sales"
            name="sales"
            options={salesList.map((s) => ({
              value: s.id,
              label: s.sales_agent_code ? `${s.full_name} · ${s.sales_agent_code}` : s.full_name,
            }))}
            defaultValue={values.sales}
            placeholder="Semua sales"
          />
        )}
        {field(
          "m-bulan",
          "Bulan pasang",
          <Input id="m-bulan" name="bulan" type="month" defaultValue={values.bulan} className="tabular-nums" />
        )}
        {field(
          "m-status",
          "Status",
          <SelectField
            id="m-status"
            name="status"
            options={MAP_STATUSES.map((s) => ({ value: s, label: MAP_STATUS_LABEL[s] }))}
            defaultValue={values.status}
            placeholder="Semua status"
          />
        )}
        {field(
          "m-tiket",
          "Keluhan",
          <SelectField
            id="m-tiket"
            name="tiket"
            options={[
              { value: "", label: "Semua" },
              { value: "1", label: "Ada keluhan terbuka" },
            ]}
            defaultValue={values.tiket}
            placeholder="Semua"
          />
        )}
        <div className="flex items-end gap-2 md:col-span-3 xl:col-span-1">
          <Button type="submit" className="flex-1 xl:flex-none">
            <Search /> Terapkan
          </Button>
          {active ? (
            <Button variant="outline" render={<Link href="/admin/peta" />} nativeButton={false}>
              <X /> Hapus filter
            </Button>
          ) : null}
        </div>
      </Form>

      <p className="text-sm text-muted-foreground" aria-live="polite">
        {points.length === 0
          ? active
            ? "Tidak ada pelanggan yang cocok dengan filter."
            : "Belum ada pelanggan aktif."
          : `${formatNumber(points.length)} titik pelanggan${truncated ? ` (dibatasi ${formatNumber(LIMIT)}; persempit filter)` : ""}`}
      </p>

      <CustomerMap points={points} hrefBase="/admin/pelanggan" showSales />
    </>
  )
}

export default function AdminPetaPage({ searchParams }: PageProps<"/admin/peta">) {
  return (
    <>
      <PageHeader
        title="Peta pelanggan"
        description="Titik pemasangan pelanggan aktif. Hijau aktif, merah suspended (layanan berhenti), kuning menunggu cocok dengan laporan."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-28 w-full rounded-3xl" />
            <Skeleton className="h-[70dvh] w-full rounded-3xl" />
          </div>
        }
      >
        <MapLoader searchParams={searchParams} />
      </Suspense>
    </>
  )
}
