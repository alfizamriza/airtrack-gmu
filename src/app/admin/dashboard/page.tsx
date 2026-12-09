import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import {
  Ban,
  BadgeCheck,
  Boxes,
  CircleDollarSign,
  GitCompareArrows,
  RotateCcw,
  Truck,
  Warehouse,
  type LucideIcon,
} from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { DEVICE_STATUS_LABEL, type DeviceStatus } from "@/lib/device-status"
import { formatNumber } from "@/lib/format"
import { ScanLookup } from "@/components/admin/scan-lookup"
import { MintBlob } from "@/components/brand"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Dashboard" }

const STATUS_CARDS: { status: DeviceStatus; icon: LucideIcon; caption: string }[] = [
  { status: "gudang", icon: Warehouse, caption: "Siap diserahkan ke sales" },
  { status: "dibawa", icon: Truck, caption: "Sedang dipegang sales" },
  { status: "terjual", icon: CircleDollarSign, caption: "Menunggu cocok laporan" },
  { status: "aktif", icon: BadgeCheck, caption: "Cocok di laporan MyRepublic" },
  { status: "retur_pelanggan", icon: RotateCcw, caption: "Ditarik, perlu cek fisik" },
  { status: "rusak", icon: Ban, caption: "Tidak bisa dipakai" },
]

// Kartu statistik: label + ikon, angka besar, keterangan satu baris (DESIGN.md 5)
function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  href,
}: {
  label: string
  value: number
  caption: string
  icon: LucideIcon
  href?: string
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-muted-foreground">{label}</span>
        <span className="flex size-9 items-center justify-center rounded-full bg-tint text-primary-strong">
          <Icon className="size-5" />
        </span>
      </div>
      <span className="text-4xl font-semibold tracking-tight text-ink tabular-nums md:text-[44px]">
        {formatNumber(value)}
      </span>
      <span className="text-[13px] text-muted-foreground">{caption}</span>
    </>
  )
  const className =
    "flex flex-col gap-2 rounded-3xl border border-border bg-card p-5 outline-none md:p-6"
  return href ? (
    <Link href={href} className={`${className} transition-colors hover:bg-tint/40 focus-visible:ring-2 focus-visible:ring-primary/30`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}

async function Welcome() {
  const profile = await requireProfile("admin")
  return (
    <span className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">
      Halo, {profile.full_name}
    </span>
  )
}

async function StatusCards() {
  await requireProfile("admin")
  const supabase = await createClient()
  // createClient() sudah memanggil io(), jadi aman membaca jam di sini.
  // Lint purity tetap menandai: dinonaktifkan per baris sesuai
  // docs/messages/blocking-prerender-current-time.md (Gotchas).
  // eslint-disable-next-line react-hooks/purity
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()

  const [countsRes, newRes, reconRes] = await Promise.all([
    supabase.from("v_device_status_counts").select("status, total"),
    supabase.from("devices").select("id", { count: "exact", head: true }).gte("created_at", weekAgo),
    supabase.from("recon_issues").select("id", { count: "exact", head: true }).eq("status", "terbuka"),
  ])

  if (countsRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Ringkasan stok gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const counts = new Map(countsRes.data.map((r) => [r.status, r.total ?? 0]))
  const total = countsRes.data.reduce((sum, r) => sum + (r.total ?? 0), 0)
  const newThisWeek = newRes.count ?? 0
  const openIssues = reconRes.count ?? 0

  return (
    <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-4">
      <StatCard
        label="Total modem"
        value={total}
        icon={Boxes}
        caption={newThisWeek > 0 ? `+${formatNumber(newThisWeek)} masuk 7 hari terakhir` : "Belum ada modem masuk 7 hari terakhir"}
        href="/admin/modem"
      />
      {STATUS_CARDS.map((c) => (
        <StatCard
          key={c.status}
          label={DEVICE_STATUS_LABEL[c.status]}
          value={counts.get(c.status) ?? 0}
          icon={c.icon}
          caption={c.caption}
          href={`/admin/modem?status=${c.status}`}
        />
      ))}
      <StatCard
        label="Pengecualian terbuka"
        value={openIssues}
        icon={GitCompareArrows}
        caption={openIssues > 0 ? "Perlu diselesaikan di Rekonsiliasi" : "Semua penjualan sesuai laporan"}
        href="/admin/rekonsiliasi"
      />
    </div>
  )
}

function StatSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-40 rounded-3xl" />
      ))}
    </div>
  )
}

export default function AdminDashboardPage() {
  return (
    <>
      {/* Kartu sambutan: teks + Scan modem + gambar modem kecil (DESIGN.md 7) */}
      <section className="relative flex items-center gap-4 overflow-hidden rounded-3xl border border-border bg-card p-5 md:p-6">
        <div className="relative z-10 flex flex-1 flex-col items-start gap-3">
          <Suspense fallback={<Skeleton className="h-8 w-56 rounded-full" />}>
            <Welcome />
          </Suspense>
          <p className="max-w-xl text-muted-foreground">
            Ringkasan stok modem MyRepublic Air hari ini. Scan SN untuk langsung melihat status dan riwayat
            modem.
          </p>
          <ScanLookup hero />
        </div>
        <div aria-hidden="true" className="relative hidden h-36 w-36 shrink-0 items-center justify-center sm:flex md:h-40 md:w-40">
          <MintBlob className="inset-0 h-full w-full" />
          <Image
            src="/images/mora-air-modem.png"
            alt=""
            width={1024}
            height={1536}
            sizes="110px"
            className="relative h-[88%] w-auto object-contain"
          />
        </div>
      </section>

      <Suspense fallback={<StatSkeleton />}>
        <StatusCards />
      </Suspense>
    </>
  )
}
