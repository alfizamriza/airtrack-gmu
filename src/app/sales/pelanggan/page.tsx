import type { Metadata } from "next"
import Link from "next/link"
import { MessageSquareWarning } from "lucide-react"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { isIncomplete, joinAddress } from "@/lib/sale"
import { formatDate } from "@/lib/format"
import { isMapStatus } from "@/lib/customer"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"
import { SegmentTabs } from "@/components/sales/segment-tabs"
import { CustomerMap } from "@/components/customer/customer-map"
import { splitByGps } from "@/lib/map-data"
import { CustomerList, type CustomerItem } from "./_components/customer-list"

export const metadata: Metadata = { title: "Pelanggan" }

// Batas wajar untuk satu sales di HP; pencarian berjalan di perangkat
const LIMIT = 500

type SearchParams = Record<string, string | string[] | undefined>

// F-31: peta pelanggan milik sales ini (RLS + filter sales_id)
async function CustomerMapLoader({ salesId }: { salesId: string }) {
  const supabase = await createClient()
  const [{ data, error }, areasRes] = await Promise.all([
    supabase
      .from("v_customer_status")
      .select("field_sale_id, customer_name, lat, lng, area_id, map_status, serial_number, open_tickets")
      .eq("sales_id", salesId)
      .order("field_sale_id")
      .limit(LIMIT),
    supabase.from("areas").select("id, name, center_lat, center_lng").order("sort_order").order("name"),
  ])
  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Peta pelanggan gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }
  // Dengan GPS = titik; tanpa GPS = satu lingkaran jumlah per area (tanpa titik palsu)
  const { points, noGps } = splitByGps(
    data,
    areasRes.data ?? [],
    (r, lat, lng) => ({
      id: r.field_sale_id,
      name: r.customer_name,
      lat,
      lng,
      status: isMapStatus(r.map_status) ? r.map_status : "menunggu",
      sn: r.serial_number,
      area: null,
      sales: null,
      openTickets: r.open_tickets ?? 0,
    }),
    (r) => ({
      id: r.field_sale_id,
      name: r.customer_name,
      sn: r.serial_number,
      status: isMapStatus(r.map_status) ? r.map_status : "menunggu",
    })
  )
  if (points.length === 0 && noGps.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card p-5 text-center text-muted-foreground">
        Belum ada pelanggan aktif untuk ditampilkan di peta.
      </p>
    )
  }
  return <CustomerMap points={points} noGps={noGps} hrefBase="/sales/pelanggan" className="h-[60dvh]" />
}

async function CustomerLoader({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const me = await requireProfile("sales")
  const sp = await searchParams
  const view = sp.tampil === "peta" ? "peta" : "daftar"
  const tabs = (
    <SegmentTabs
      label="Tampilan"
      active={view}
      tabs={[
        { value: "daftar", label: "Daftar", href: "/sales/pelanggan" },
        { value: "peta", label: "Peta", href: "/sales/pelanggan?tampil=peta" },
      ]}
    />
  )
  if (view === "peta") {
    return (
      <>
        {tabs}
        <CustomerMapLoader salesId={me.id} />
      </>
    )
  }
  const supabase = await createClient()
  // RLS: sales hanya membaca field_sales miliknya, dan devices yang dijual ke pelanggannya
  const { data, error } = await supabase
    .from("field_sales")
    .select(
      "id, customer_name, customer_phone, address, village, lat, lng, photo_house_path, photo_device_path, is_legacy, ownership_type, match_status, sold_at, plan:plans(name), device:devices(serial_number)"
    )
    .eq("sales_id", me.id)
    .eq("sale_status", "aktif")
    .order("sold_at", { ascending: false })
    .limit(LIMIT)

  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Daftar pelanggan gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }

  const items: CustomerItem[] = data.map((c) => ({
    id: c.id,
    name: c.customer_name,
    address: joinAddress(c.address, c.village),
    sn: c.device?.serial_number ?? "-",
    plan: c.plan?.name ?? null,
    ownership: c.ownership_type,
    installedAt: formatDate(c.sold_at),
    match: c.match_status,
    incomplete: isIncomplete(c),
  }))

  return (
    <>
      {tabs}
      <CustomerList items={items} />
    </>
  )
}

export default function SalesPelangganPage({ searchParams }: PageProps<"/sales/pelanggan">) {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Pelanggan saya</h1>
        <Link
          href="/sales/keluhan/baru"
          className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 text-[15px] font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <MessageSquareWarning className="size-4" /> Keluhan
        </Link>
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-12 rounded-full" />
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-36 rounded-3xl" />
            <Skeleton className="h-36 rounded-3xl" />
          </div>
        }
      >
        <CustomerLoader searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
