import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate } from "@/lib/format"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"
import { CustomerList, type CustomerItem } from "./_components/customer-list"

export const metadata: Metadata = { title: "Pelanggan" }

// Batas wajar untuk satu sales di HP; pencarian berjalan di perangkat
const LIMIT = 500

async function CustomerLoader() {
  const me = await requireProfile("sales")
  const supabase = await createClient()
  // RLS: sales hanya membaca field_sales miliknya, dan devices yang dijual ke pelanggannya
  const { data, error } = await supabase
    .from("field_sales")
    .select(
      "id, customer_name, address, village, ownership_type, match_status, sold_at, plan:plans(name), device:devices(serial_number)"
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
    address: c.village ? `${c.address}, ${c.village}` : c.address,
    sn: c.device?.serial_number ?? "-",
    plan: c.plan?.name ?? null,
    ownership: c.ownership_type,
    installedAt: formatDate(c.sold_at),
    match: c.match_status,
  }))

  return <CustomerList items={items} />
}

export default function SalesPelangganPage() {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Pelanggan saya</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-36 rounded-3xl" />
            <Skeleton className="h-36 rounded-3xl" />
          </div>
        }
      >
        <CustomerLoader />
      </Suspense>
    </div>
  )
}
