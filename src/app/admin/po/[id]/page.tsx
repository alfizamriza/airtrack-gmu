import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ArrowLeft } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate } from "@/lib/format"
import { Skeleton } from "@/components/ui/skeleton"
import { BatchStatusBadge } from "../_components/batch-status"
import { ScanPanel } from "./_components/scan-panel"

export const metadata: Metadata = { title: "Scan modem masuk" }

async function BatchScan({ params }: { params: PageProps<"/admin/po/[id]">["params"] }) {
  await requireProfile("admin")
  const { id: rawId } = await params
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) notFound()

  const supabase = await createClient()
  const [batchRes, countRes, materialsRes] = await Promise.all([
    supabase
      .from("stock_batches")
      .select("id, po_number, received_at, qty_expected, status, note")
      .eq("id", id)
      .maybeSingle(),
    supabase.from("devices").select("id", { count: "exact", head: true }).eq("batch_id", id),
    supabase.from("materials").select("id, material_code, name").order("name"),
  ])

  if (batchRes.error || countRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data batch gagal dimuat. Muat ulang halaman.
      </p>
    )
  }
  const batch = batchRes.data
  if (!batch) notFound()

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/po"
          className="flex w-fit items-center gap-1 rounded-full text-sm font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <ArrowLeft className="size-4" /> Stok masuk
        </Link>
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-1">
            <h1 className="flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight text-ink md:text-3xl">
              <span className="font-mono">PO {batch.po_number}</span>
              <BatchStatusBadge status={batch.status} />
            </h1>
            <p className="text-muted-foreground">
              Diterima {formatDate(batch.received_at)}
              {batch.note ? ` · ${batch.note}` : null}
            </p>
          </div>
        </div>
      </div>

      <ScanPanel
        batch={{
          id: batch.id,
          poNumber: batch.po_number,
          expected: batch.qty_expected,
          isOpen: batch.status === "terbuka",
        }}
        initialScanned={countRes.count ?? 0}
        materials={(materialsRes.data ?? []).map((m) => ({
          value: String(m.id),
          label: `${m.material_code} · ${m.name}`,
        }))}
      />
    </>
  )
}

export default function BatchScanPage({ params }: PageProps<"/admin/po/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-64 rounded-full" />
          <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <Skeleton className="h-96 rounded-3xl" />
            <Skeleton className="h-64 rounded-3xl" />
          </div>
        </div>
      }
    >
      <BatchScan params={params} />
    </Suspense>
  )
}
