import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import {
  ArrowRightLeft,
  ArrowUpRight,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  Handshake,
  PackageMinus,
} from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatNumber, todayWib } from "@/lib/format"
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
  return <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{formatNumber(count ?? 0)}</span>
}

// Terjual bulan ini (WIB). todayWib() membaca jam: aman karena setelah createClient() (io()).
async function SoldThisMonth() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  const monthStart = `${todayWib().slice(0, 7)}-01T00:00:00+07:00`
  const { count, error } = await supabase
    .from("field_sales")
    .select("id", { count: "exact", head: true })
    .eq("sales_id", profile.id)
    .eq("sale_status", "aktif")
    .gte("sold_at", monthStart)

  if (error) return <span className="text-base text-danger-foreground">Gagal memuat.</span>
  return <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{formatNumber(count ?? 0)}</span>
}

// AGEN di laporan performa: agen baru yang diverifikasi admin bulan ini (WIB)
async function AgentsThisMonth() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  const monthStart = `${todayWib().slice(0, 7)}-01T00:00:00+07:00`
  const { count, error } = await supabase
    .from("agent_recruits")
    .select("id", { count: "exact", head: true })
    .eq("sales_id", profile.id)
    .eq("status", "terverifikasi")
    .gte("verified_at", monthStart)

  if (error) return <span className="text-base text-danger-foreground">Gagal memuat.</span>
  return <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums">{formatNumber(count ?? 0)}</span>
}

// F-13: pengingat transfer masuk yang menunggu konfirmasi
async function IncomingTransferAlert() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  const { count } = await supabase
    .from("device_requests")
    .select("id", { count: "exact", head: true })
    .eq("type", "transfer")
    .eq("status", "menunggu")
    .eq("to_user_id", profile.id)
  if (!count) return null
  return (
    <Link
      href="/sales/modem"
      className="flex items-center gap-3 rounded-3xl border-2 border-primary bg-tint p-4 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <ArrowRightLeft className="size-5" />
      </span>
      <span className="flex flex-1 flex-col">
        <span className="font-medium text-ink">{formatNumber(count)} transfer masuk</span>
        <span className="text-sm text-muted-foreground">Terima setelah modem fisiknya Anda pegang.</span>
      </span>
      <ChevronRight className="size-5 text-primary-strong" />
    </Link>
  )
}

// F-36 – F-39: tugas follow-up jatuh tempo hari ini (termasuk yang terlambat)
// F-52: penarikan yang ditugaskan ke sales ini. Tidak tampil kalau tidak ada.
async function PickupToday() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  const today = todayWib()
  const { data, error } = await supabase
    .from("device_pickups")
    .select("scheduled_at")
    .eq("assigned_to", profile.id)
    .in("status", ["perlu_ditarik", "dijadwalkan"])
  if (error || !data || data.length === 0) return null
  const due = data.filter((p) => !p.scheduled_at || p.scheduled_at <= today).length
  const late = data.filter((p) => p.scheduled_at && p.scheduled_at < today).length
  return (
    <Link
      href="/sales/followup?tab=penarikan"
      className="flex items-center gap-3 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-warning text-warning-foreground">
        <PackageMinus className="size-5" />
      </span>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="font-medium text-ink">
          <span className="tabular-nums">{formatNumber(data.length)}</span> modem perlu ditarik
        </span>
        <span className="text-sm text-muted-foreground">
          {late > 0 ? (
            <span className="text-danger-foreground">
              <span className="tabular-nums">{formatNumber(late)}</span> lewat jadwal
            </span>
          ) : due > 0 ? (
            <>
              <span className="tabular-nums">{formatNumber(due)}</span> dijadwalkan hari ini
            </>
          ) : (
            "Scan SN dan foto modem saat menarik."
          )}
        </span>
      </span>
      <ChevronRight className="size-5 text-primary-strong" />
    </Link>
  )
}

async function FollowupToday() {
  const profile = await requireProfile("sales")
  const supabase = await createClient()
  const today = todayWib()
  const base = () =>
    supabase
      .from("followups")
      .select("id", { count: "exact", head: true })
      .eq("assigned_to", profile.id)
      .eq("status", "terjadwal")
  const [dueRes, lateRes] = await Promise.all([base().lte("due_at", today), base().lt("due_at", today)])

  if (dueRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Tugas follow-up gagal dimuat.
      </p>
    )
  }
  const due = dueRes.count ?? 0
  const late = lateRes.count ?? 0
  if (due === 0) {
    return (
      <div className="flex items-start gap-3 rounded-3xl border border-border bg-card p-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary-strong">
          <ClipboardList className="size-5" />
        </span>
        <div className="flex flex-col gap-1">
          <span className="font-medium text-ink">Belum ada tugas</span>
          <span className="text-sm text-muted-foreground">Follow-up pelanggan akan muncul di sini.</span>
        </div>
      </div>
    )
  }
  return (
    <Link
      href="/sales/followup"
      className="flex items-center gap-3 rounded-3xl border-2 border-primary bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
        <ClipboardList className="size-5" />
      </span>
      <span className="flex flex-1 flex-col gap-0.5">
        <span className="font-medium text-ink">
          <span className="tabular-nums">{formatNumber(due)}</span> follow-up hari ini
        </span>
        <span className="text-sm text-muted-foreground">
          {late > 0 ? (
            <span className="text-danger-foreground">
              <span className="tabular-nums">{formatNumber(late)}</span> lewat jatuh tempo
            </span>
          ) : (
            "Hubungi pelanggan lewat WhatsApp, lalu catat hasilnya."
          )}
        </span>
      </span>
      <ChevronRight className="size-5 text-primary-strong" />
    </Link>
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
        <Suspense fallback={null}>
          <IncomingTransferAlert />
        </Suspense>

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

        <Link
          href="/sales/pelanggan"
          className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="flex flex-1 flex-col gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">Terjual bulan ini</span>
            <Suspense fallback={<Skeleton className="h-10 w-16 rounded-xl" />}>
              <SoldThisMonth />
            </Suspense>
            <span className="flex items-center gap-1 text-sm font-medium text-primary-strong">
              Lihat pelanggan <ArrowUpRight className="size-4" />
            </span>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center self-start rounded-full bg-tint text-primary-strong">
            <CircleDollarSign className="size-5" />
          </span>
        </Link>

        <Link
          href="/sales/agen"
          className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5 outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <div className="flex flex-1 flex-col gap-2">
            <span className="text-[13px] font-medium text-muted-foreground">Agen baru bulan ini</span>
            <Suspense fallback={<Skeleton className="h-10 w-16 rounded-xl" />}>
              <AgentsThisMonth />
            </Suspense>
            <span className="flex items-center gap-1 text-sm font-medium text-primary-strong">
              Rekrut agen <ArrowUpRight className="size-4" />
            </span>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center self-start rounded-full bg-tint text-primary-strong">
            <Handshake className="size-5" />
          </span>
        </Link>

        <section aria-labelledby="tugas" className="flex flex-col gap-3">
          <h2 id="tugas" className="text-lg font-semibold tracking-tight text-ink">
            Tugas hari ini
          </h2>
          <Suspense fallback={<Skeleton className="h-24 rounded-3xl" />}>
            <FollowupToday />
          </Suspense>
          <Suspense fallback={null}>
            <PickupToday />
          </Suspense>
        </section>
      </div>
    </>
  )
}
