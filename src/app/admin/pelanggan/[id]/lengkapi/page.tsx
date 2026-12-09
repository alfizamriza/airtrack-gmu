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
  const me = await requireProfile("admin")
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const supabase = await createClient()
  const [data, salesRes] = await Promise.all([
    loadCompleteCustomer(supabase, id),
    supabase
      .from("profiles")
      .select("id, full_name, sales_agent_code")
      .eq("role", "sales")
      .eq("is_active", true)
      .order("full_name"),
  ])
  if (!data) notFound()
  const options = (salesRes.data ?? []).map((s) => ({
    value: s.id,
    label: s.sales_agent_code ? `${s.full_name} (${s.sales_agent_code})` : s.full_name,
  }))
  return (
    <div className="max-w-2xl">
      <CompleteCustomerForm
        initial={data.initial}
        userId={me.id}
        maxAccuracy={data.maxAccuracy}
        backHref={`/admin/pelanggan/${id}`}
        sales={{ options, current: data.salesId }}
      />
    </div>
  )
}

export default function AdminCompleteCustomerPage({ params }: PageProps<"/admin/pelanggan/[id]/lengkapi">) {
  return (
    <>
      <div className="flex flex-col gap-2">
        <Link
          href="/admin/pelanggan"
          className="inline-flex w-fit items-center gap-1 rounded-full text-sm text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <ChevronLeft className="size-4" /> Pelanggan
        </Link>
        <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Lengkapi data</h1>
        <p className="text-muted-foreground">
          Pelanggan lama dari laporan MyRepublic. Foto yang diunggah admin hanya bisa dilihat admin.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[480px] max-w-2xl rounded-3xl" />}>
        <CompleteLoader params={params} />
      </Suspense>
    </>
  )
}
