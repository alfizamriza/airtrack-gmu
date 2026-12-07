import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { ArrowUpRight, ClipboardList } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatNumber } from "@/lib/format"
import { BackgroundArcs, BrandMark, MintBlob } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Beranda" }

async function Greeting() {
  const profile = await requireProfile("sales")
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Halo, {profile.full_name}</h1>
      {profile.sales_agent_code ? (
        <p className="text-sm text-muted-foreground">
          Kode sales <span className="font-mono tabular-nums">{profile.sales_agent_code}</span>
        </p>
      ) : null}
    </div>
  )
}

async function HeldCount() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  // RLS: sales hanya bisa membaca modem yang dipegangnya
  const { count, error } = await supabase
    .from("devices")
    .select("id", { count: "exact", head: true })
    .eq("holder_id", profile.id)
    .eq("status", "dibawa")

  if (error) {
    return <span className="text-base text-danger-foreground">Gagal memuat. Muat ulang halaman.</span>
  }
  return (
    <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums">
      {formatNumber(count ?? 0)}
    </span>
  )
}

export default function SalesBerandaPage() {
  return (
    <>
      {/* Header tinted dengan sapaan (DESIGN.md 7. Sales) */}
      <header className="relative isolate overflow-hidden rounded-b-3xl bg-tint px-4 pt-4 pb-8">
        <BackgroundArcs className="-z-10" />
        <div className="flex items-center justify-between">
          <BrandMark />
          <LogoutButton compact />
        </div>
        <div className="mt-6">
          <Suspense fallback={<Skeleton className="h-8 w-48 rounded-full bg-card/70" />}>
            <Greeting />
          </Suspense>
        </div>
      </header>

      <div className="-mt-4 flex flex-col gap-4 px-4">
        {/* Kartu besar "Modem dipegang" */}
        <Link
          href="/sales/modem"
          className="relative flex items-center gap-4 overflow-hidden rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="relative z-10 flex flex-1 flex-col gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">Modem dipegang</span>
            <Suspense fallback={<Skeleton className="h-10 w-16 rounded-xl" />}>
              <HeldCount />
            </Suspense>
            <span className="flex items-center gap-1 text-sm font-medium text-primary-strong">
              Lihat modem <ArrowUpRight className="size-4" />
            </span>
          </div>
          <div aria-hidden="true" className="relative flex size-28 shrink-0 items-center justify-center">
            <MintBlob className="inset-0 h-full w-full" />
            <Image
              src="/images/mora-air-modem.png"
              alt=""
              width={1024}
              height={1536}
              sizes="80px"
              className="relative h-[88%] w-auto object-contain"
            />
          </div>
        </Link>

        <section aria-labelledby="tugas" className="flex flex-col gap-3">
          <h2 id="tugas" className="text-lg font-semibold tracking-tight text-ink">
            Tugas hari ini
          </h2>
          <div className="flex items-start gap-3 rounded-3xl border border-border bg-card p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary-strong">
              <ClipboardList className="size-5" />
            </span>
            <div className="flex flex-col gap-1">
              <span className="font-medium text-ink">Belum ada tugas</span>
              <span className="text-sm text-muted-foreground">
                Follow-up pelanggan dan penarikan modem akan muncul di sini.
              </span>
            </div>
          </div>
        </section>
      </div>
    </>
  )
}
