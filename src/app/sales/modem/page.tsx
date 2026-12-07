import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDate, formatDateTime } from "@/lib/format"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"
import { HeldDevices } from "./_components/held-devices"
import { IncomingTransfers } from "./_components/incoming-transfers"
import type { HeldDevice, IncomingTransfer, OutgoingRequest, SalesTarget } from "./_components/types"

export const metadata: Metadata = { title: "Modem saya" }

async function HoldingLoader() {
  const me = await requireProfile("sales")
  const supabase = await createClient()

  const [devicesRes, requestsRes, salesRes] = await Promise.all([
    supabase
      .from("devices")
      .select("id, serial_number, imei, updated_at, material:materials(name)")
      .eq("holder_id", me.id)
      .eq("status", "dibawa")
      .order("updated_at", { ascending: false }),
    // RLS: sales hanya melihat permintaan yang ia ajukan atau yang ditujukan kepadanya
    supabase
      .from("device_requests")
      .select(
        "id, type, device_id, from_user_id, to_user_id, note, created_at, device:devices(serial_number), from_user:profiles!device_requests_from_user_id_fkey(full_name), to_user:profiles!device_requests_to_user_id_fkey(full_name)"
      )
      .eq("status", "menunggu")
      .order("created_at", { ascending: true }),
    supabase
      .from("profiles")
      .select("id, full_name, sales_agent_code")
      .eq("role", "sales")
      .eq("is_active", true)
      .neq("id", me.id)
      .order("full_name"),
  ])

  if (devicesRes.error || requestsRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data modem gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const devices: HeldDevice[] = devicesRes.data.map((d) => ({
    id: d.id,
    sn: d.serial_number,
    imei: d.imei,
    material: d.material?.name ?? null,
    since: formatDate(d.updated_at),
  }))

  const outgoing: OutgoingRequest[] = requestsRes.data
    .filter((r) => r.from_user_id === me.id)
    .map((r) => ({
      id: r.id,
      deviceId: r.device_id,
      type: r.type,
      to: r.to_user?.full_name ?? null,
      createdAt: formatDateTime(r.created_at),
    }))

  const incoming: IncomingTransfer[] = requestsRes.data
    .filter((r) => r.type === "transfer" && r.to_user_id === me.id)
    .map((r) => ({
      id: r.id,
      sn: r.device?.serial_number ?? "-",
      from: r.from_user?.full_name ?? "sales lain",
      note: r.note,
      createdAt: formatDateTime(r.created_at),
    }))

  const targets: SalesTarget[] = (salesRes.data ?? []).map((s) => ({
    value: s.id,
    label: s.sales_agent_code ? `${s.full_name} · ${s.sales_agent_code}` : s.full_name,
  }))

  return (
    <>
      <IncomingTransfers items={incoming} />
      <HeldDevices devices={devices} outgoing={outgoing} targets={targets} />
    </>
  )
}

export default function SalesModemPage() {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Modem saya</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-3">
            <Skeleton className="h-7 w-40 rounded-full" />
            <Skeleton className="h-32 rounded-3xl" />
            <Skeleton className="h-32 rounded-3xl" />
          </div>
        }
      >
        <HoldingLoader />
      </Suspense>
    </div>
  )
}
