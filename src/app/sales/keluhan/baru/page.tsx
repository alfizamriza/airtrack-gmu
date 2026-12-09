import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"
import { ChevronLeft } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { joinAddress } from "@/lib/sale"
import { Skeleton } from "@/components/ui/skeleton"
import { TicketForm, type TicketCustomer } from "./_components/ticket-form"

export const metadata: Metadata = { title: "Laporkan keluhan" }

async function TicketLoader({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const me = await requireProfile("sales")
  const sp = await searchParams
  const supabase = await createClient()
  const raw = Array.isArray(sp.pelanggan) ? sp.pelanggan[0] : sp.pelanggan
  const wanted = raw && /^\d+$/.test(raw) ? Number(raw) : null

  const { data, error } = await supabase
    .from("field_sales")
    .select("id, customer_name, address, village, device:devices!field_sales_device_id_fkey(serial_number)")
    .eq("sales_id", me.id)
    .eq("sale_status", "aktif")
    .order("customer_name")
    .limit(500)

  if (error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Daftar pelanggan gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }

  const customers: TicketCustomer[] = data.map((c) => ({
    id: c.id,
    name: c.customer_name,
    sn: c.device?.serial_number ?? "-",
    address: joinAddress(c.address, c.village),
  }))
  const initialId = wanted && customers.some((c) => c.id === wanted) ? wanted : null

  return <TicketForm customers={customers} initialId={initialId} userId={me.id} />
}

export default function SalesNewTicketPage({ searchParams }: PageProps<"/sales/keluhan/baru">) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
      <Link
        href="/sales/pelanggan"
        className="inline-flex h-11 w-fit items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <ChevronLeft className="size-5" /> Pelanggan saya
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Laporkan keluhan</h1>
        <p className="text-sm text-muted-foreground">
          Keluhan dikirim ke admin. Setelah ditangani, Anda mendapat tugas follow-up untuk menanyakan ke pelanggan.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 rounded-xl" />
            <Skeleton className="h-96 rounded-3xl" />
          </div>
        }
      >
        <TicketLoader searchParams={searchParams} />
      </Suspense>
    </div>
  )
}
