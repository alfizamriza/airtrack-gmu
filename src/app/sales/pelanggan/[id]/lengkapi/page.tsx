import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ChevronLeft } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { loadCompleteCustomer } from "@/lib/complete-customer"
import { Skeleton } from "@/components/ui/skeleton"
import { CompleteCustomerForm } from "@/components/customer/complete-customer-form"

export const metadata: Metadata = { title: "Lengkapi data pelanggan" }

async function CompleteLoader({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireProfile("sales")
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const supabase = await createClient()
  const data = await loadCompleteCustomer(supabase, id)
  if (!data || data.salesId !== me.id) notFound()
  return (
    <CompleteCustomerForm
      initial={data.initial}
      userId={me.id}
      maxAccuracy={data.maxAccuracy}
      backHref={`/sales/pelanggan/${id}`}
    />
  )
}

export default function SalesCompleteCustomerPage({ params }: PageProps<"/sales/pelanggan/[id]/lengkapi">) {
  return (
    <div className="flex flex-col gap-4 px-4 pt-4 pb-4">
      <Link
        href="/sales/pelanggan"
        className="inline-flex h-11 w-fit items-center gap-1 rounded-full pr-3 text-[15px] font-medium text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        <ChevronLeft className="size-5" /> Pelanggan saya
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Lengkapi data</h1>
        <p className="text-sm text-muted-foreground">
          Pelanggan lama dari laporan MyRepublic. Isi yang Anda ketahui; bisa dilanjutkan lain kali.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-80 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        }
      >
        <CompleteLoader params={params} />
      </Suspense>
    </div>
  )
}
