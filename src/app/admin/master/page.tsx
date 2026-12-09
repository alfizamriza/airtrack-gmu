import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { MasterManager } from "./_components/master-manager"

export const metadata: Metadata = { title: "Master" }

async function MasterContent() {
  await requireProfile("admin")
  const supabase = await createClient()

  const [areas, cityMaps, asms, materials, plans, settings] = await Promise.all([
    supabase.from("areas").select("id, name, center_lat, center_lng").order("sort_order").order("name"),
    supabase.from("city_area_map").select("id, city_name, area_id, area:areas(name)").order("city_name"),
    supabase.from("asms").select("id, asm_code, asm_name, bsm_code, bsm_name").order("asm_name"),
    supabase.from("materials").select("id, material_code, name").order("name"),
    supabase
      .from("plans")
      .select("id, name, price_before_tax, is_active")
      .order("is_active", { ascending: false })
      .order("name"),
    supabase.from("app_settings").select("key, value, description").order("key"),
  ])

  const results = { areas, cityMaps, asms, materials, plans, settings }
  const failed = Object.entries(results).filter(([, r]) => r.error)
  if (failed.length > 0) {
    // Tampil di log Vercel/dev: tabel mana yang gagal dan kenapa (mis. migrasi belum dijalankan)
    for (const [name, r] of failed) console.error(`[master] ${name} gagal dimuat:`, r.error?.code, r.error?.message)
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Master data gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  return (
    <MasterManager
      data={{
        areas: areas.data ?? [],
        cityMaps: cityMaps.data ?? [],
        asms: asms.data ?? [],
        materials: materials.data ?? [],
        plans: plans.data ?? [],
        settings: settings.data ?? [],
      }}
    />
  )
}

export default function MasterPage() {
  return (
    <>
      <PageHeader
        title="Master data"
        description="Area, pemetaan city, ASM/BSM, material, paket, dan pengaturan. Data tidak dihapus, cukup diubah atau dinonaktifkan."
      />
      <Suspense
        fallback={
          <div className="flex flex-col gap-4">
            <Skeleton className="h-11 w-full max-w-lg rounded-full" />
            <Skeleton className="h-80 w-full rounded-3xl" />
          </div>
        }
      >
        <MasterContent />
      </Suspense>
    </>
  )
}
