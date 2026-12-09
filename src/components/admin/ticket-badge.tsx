import { cache } from "react"
import { createClient } from "@/lib/supabase/server"

// Satu query per request walau badge dirender di menu desktop dan menu HP
const countNewTickets = cache(async () => {
  const supabase = await createClient()
  const { count } = await supabase.from("tickets").select("id", { count: "exact", head: true }).eq("status", "baru")
  return count ?? 0
})

// Jumlah tiket keluhan baru di menu Keluhan. Membaca sesi: render di dalam <Suspense>.
export async function TicketNewBadge() {
  const n = await countNewTickets()
  if (n === 0) return null
  return (
    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-danger px-2 text-[13px] font-medium text-danger-foreground tabular-nums">
      <span className="sr-only">, </span>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> baru</span>
    </span>
  )
}

const countPendingPickups = cache(async () => {
  const supabase = await createClient()
  const { count } = await supabase
    .from("device_pickups")
    .select("id", { count: "exact", head: true })
    .eq("status", "perlu_ditarik")
  return count ?? 0
})

// Jumlah penarikan yang belum dijadwalkan di menu Penarikan. Membaca sesi: render di dalam <Suspense>.
export async function PickupPendingBadge() {
  const n = await countPendingPickups()
  if (n === 0) return null
  return (
    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-warning px-2 text-[13px] font-medium text-warning-foreground tabular-nums">
      <span className="sr-only">, </span>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> perlu ditarik</span>
    </span>
  )
}

const countWaitingAgents = cache(async () => {
  const supabase = await createClient()
  const { count } = await supabase
    .from("agent_recruits")
    .select("id", { count: "exact", head: true })
    .eq("status", "calon")
  return count ?? 0
})

// Jumlah calon agen yang menunggu verifikasi di menu Agen. Membaca sesi: render di dalam <Suspense>.
export async function AgentWaitingBadge() {
  const n = await countWaitingAgents()
  if (n === 0) return null
  return (
    <span className="ml-auto inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-warning px-2 text-[13px] font-medium text-warning-foreground tabular-nums">
      <span className="sr-only">, </span>
      {n > 99 ? "99+" : n}
      <span className="sr-only"> menunggu verifikasi</span>
    </span>
  )
}
