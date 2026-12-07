import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDateTime } from "@/lib/format"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { HandoverPanel, type SalesOption } from "./_components/handover-panel"
import { ReturnPanel } from "./_components/return-panel"
import { TransferList } from "./_components/transfer-list"
import { DistribusiTabs } from "./_components/distribusi-tabs"
import { DISTRIBUSI_TABS, type DistribusiTab, type PendingRequest } from "./_components/types"

export const metadata: Metadata = { title: "Distribusi" }

function label(p: { full_name: string; sales_agent_code: string | null } | null): string {
  if (!p) return "-"
  return p.sales_agent_code ? `${p.full_name} (${p.sales_agent_code})` : p.full_name
}

async function DistribusiLoader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()

  const [salesRes, summaryRes, requestsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, sales_agent_code")
      .eq("role", "sales")
      .eq("is_active", true)
      .order("full_name"),
    supabase.from("v_sales_summary").select("sales_id, modem_dipegang"),
    supabase
      .from("device_requests")
      .select(
        "id, type, note, created_at, device:devices(serial_number), from_user:profiles!device_requests_from_user_id_fkey(full_name, sales_agent_code), to_user:profiles!device_requests_to_user_id_fkey(full_name, sales_agent_code)"
      )
      .eq("status", "menunggu")
      .order("created_at", { ascending: true }),
  ])

  if (salesRes.error || requestsRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data distribusi gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const held = new Map((summaryRes.data ?? []).map((s) => [s.sales_id, s.modem_dipegang ?? 0]))
  const sales: SalesOption[] = salesRes.data.map((s) => ({
    value: s.id,
    name: s.full_name,
    label: s.sales_agent_code ? `${s.full_name} · ${s.sales_agent_code}` : s.full_name,
    held: held.get(s.id) ?? 0,
  }))

  const toPending = (r: (typeof requestsRes.data)[number]): PendingRequest => ({
    id: r.id,
    sn: r.device?.serial_number ?? "-",
    from: label(r.from_user),
    to: r.to_user ? label(r.to_user) : null,
    note: r.note,
    createdAt: formatDateTime(r.created_at),
  })
  const returns = requestsRes.data.filter((r) => r.type === "retur").map(toPending)
  const transfers = requestsRes.data.filter((r) => r.type === "transfer").map(toPending)

  const rawTab = Array.isArray(sp.tab) ? sp.tab[0] : sp.tab
  const initialTab: DistribusiTab = DISTRIBUSI_TABS.includes(rawTab as DistribusiTab) ? (rawTab as DistribusiTab) : "serah"

  return (
    <DistribusiTabs
      initialTab={initialTab}
      returCount={returns.length}
      transferCount={transfers.length}
      handover={<HandoverPanel sales={sales} />}
      retur={<ReturnPanel requests={returns} />}
      transfer={<TransferList requests={transfers} />}
    />
  )
}

export default function DistribusiPage({ searchParams }: PageProps<"/admin/distribusi">) {
  return (
    <>
      <PageHeader
        title="Distribusi"
        description="Serah terima modem ke sales, terima retur ke gudang, dan pantau transfer antar sales."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4 md:gap-6">
            <Skeleton className="h-11 w-80 rounded-full" />
            <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
              <Skeleton className="h-96 rounded-3xl" />
              <Skeleton className="h-56 rounded-3xl" />
            </div>
          </div>
        }
      >
        <DistribusiLoader searchParams={searchParams} />
      </Suspense>
    </>
  )
}
