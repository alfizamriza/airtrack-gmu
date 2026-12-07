import type { Metadata } from "next"
import { Suspense } from "react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { PageHeader } from "@/components/page-header"
import { Skeleton } from "@/components/ui/skeleton"
import { SalesManager } from "./_components/sales-manager"
import type { AccountRow } from "./types"

export const metadata: Metadata = { title: "Sales" }

async function SalesData() {
  const me = await requireProfile("admin")
  const supabase = await createClient()

  const [profilesRes, summaryRes, areasRes, asmsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select(
        "id, full_name, role, sales_agent_code, phone, area_id, asm_id, is_active, must_change_password, area:areas(name), asm:asms(asm_code, asm_name)"
      )
      .order("full_name"),
    supabase.from("v_sales_summary").select("sales_id, modem_dipegang"),
    supabase.from("areas").select("id, name").order("name"),
    supabase.from("asms").select("id, asm_code, asm_name").order("asm_name"),
  ])

  if (profilesRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Data akun gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const held = new Map((summaryRes.data ?? []).map((s) => [s.sales_id, s.modem_dipegang ?? 0]))

  const rows: AccountRow[] = profilesRes.data.map(({ area, asm, ...p }) => ({
    ...p,
    area_name: area?.name ?? null,
    asm_label: asm ? `${asm.asm_code} · ${asm.asm_name}` : null,
    modem_dipegang: held.get(p.id) ?? 0,
  }))

  return (
    <SalesManager
      rows={rows}
      meId={me.id}
      areas={(areasRes.data ?? []).map((a) => ({ value: String(a.id), label: a.name }))}
      asms={(asmsRes.data ?? []).map((a) => ({
        value: String(a.id),
        label: `${a.asm_code} · ${a.asm_name}`,
      }))}
    />
  )
}

function SalesSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Skeleton className="h-11 w-36 rounded-full" />
        <Skeleton className="h-11 w-36 rounded-full" />
      </div>
      <Skeleton className="h-96 w-full rounded-3xl" />
    </div>
  )
}

export default function SalesPage() {
  return (
    <>
      <PageHeader
        title="Sales"
        description="Kelola akun sales dan admin: tambah, ubah data, reset password, nonaktifkan."
      />
      <Suspense fallback={<SalesSkeleton />}>
        <SalesData />
      </Suspense>
    </>
  )
}
