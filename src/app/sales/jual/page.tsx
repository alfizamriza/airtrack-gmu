import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatRupiah } from "@/lib/format"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"
import { OfflineQueue } from "./_components/offline-queue"
import { SellWizard } from "./_components/sell-wizard"

export const metadata: Metadata = { title: "Jual" }

const DEFAULT_MAX_ACCURACY = 50

async function SellLoader() {
  const me = await requireProfile("sales")
  const supabase = await createClient()
  const [plansRes, areasRes, settingRes] = await Promise.all([
    supabase.from("plans").select("id, name, price_before_tax").eq("is_active", true).order("name"),
    supabase.from("areas").select("id, name").order("sort_order").order("name"),
    supabase.from("app_settings").select("value").eq("key", "gps_max_accuracy_m").maybeSingle(),
  ])

  if (plansRes.error || areasRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data paket dan area gagal dimuat. Periksa sinyal, lalu muat ulang halaman.
      </p>
    )
  }
  if (plansRes.data.length === 0 || areasRes.data.length === 0) {
    return (
      <p role="alert" className="rounded-3xl bg-warning p-5 text-warning-foreground">
        {plansRes.data.length === 0 ? "Belum ada paket aktif" : "Belum ada area"}. Hubungi admin untuk melengkapi master
        data sebelum menjual.
      </p>
    )
  }

  const parsedMax = Number.parseInt(settingRes.data?.value ?? "", 10)
  const maxAccuracy = Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : DEFAULT_MAX_ACCURACY

  return (
    <>
      <SellWizard
        userId={me.id}
        maxAccuracy={maxAccuracy}
        plans={plansRes.data.map((p) => ({
          value: String(p.id),
          label: p.price_before_tax != null ? `${p.name} · ${formatRupiah(p.price_before_tax)}` : p.name,
        }))}
        areas={areasRes.data.map((a) => ({ value: String(a.id), label: a.name }))}
      />
      <OfflineQueue userId={me.id} />
    </>
  )
}

export default function SalesJualPage() {
  return (
    <div className="flex flex-col gap-6 px-4 pt-4 pb-4">
      <header className="flex items-center justify-between">
        <BrandMark />
        <LogoutButton compact />
      </header>
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Jual modem</h1>
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-6 w-full rounded-full" />
            <Skeleton className="h-72 rounded-3xl" />
          </div>
        }
      >
        <SellLoader />
      </Suspense>
    </div>
  )
}
