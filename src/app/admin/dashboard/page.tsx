import type { Metadata } from "next"
import Form from "next/form"
import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import {
  ArrowRight,
  Ban,
  BadgeCheck,
  Boxes,
  Building2,
  CircleDollarSign,
  Clock,
  GitCompareArrows,
  MapPinOff,
  PackagePlus,
  RotateCcw,
  Truck,
  Warehouse,
  type LucideIcon,
} from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { DEVICE_STATUS_LABEL, type DeviceStatus } from "@/lib/device-status"
import { formatDate, formatDateTime, formatNumber, todayWib } from "@/lib/format"
import { periodFromParam, periodLabel } from "@/lib/performance"
import { loadAreaStock } from "@/lib/area-stock"
import { daysAgoIso, daysSince, periodBounds } from "@/lib/report-range"
import { AreaStockTable } from "@/components/admin/area-stock-table"
import { ScanLookup } from "@/components/admin/scan-lookup"
import { MintBlob } from "@/components/brand"
import { InfoHint } from "@/components/info-hint"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "Dashboard" }

type SearchParams = Record<string, string | string[] | undefined>

// Stok saat ini (tidak ikut periode)
const STOCK_CARDS: { status: DeviceStatus; icon: LucideIcon; caption: string }[] = [
  { status: "gudang", icon: Warehouse, caption: "Siap diserahkan ke sales" },
  { status: "dibawa", icon: Truck, caption: "Sedang dipegang sales" },
  { status: "retur_pelanggan", icon: RotateCcw, caption: "Ditarik dari pelanggan, belum diantar ke Mora" },
  { status: "rusak", icon: Ban, caption: "Tidak bisa dipakai" },
  { status: "dikembalikan_mora", icon: Building2, caption: "Sudah diserahkan ke kantor Mora Banda Aceh" },
]
// Sudah keluar dari stok GMU: tidak ikut "Total modem"
const OUT_OF_STOCK: DeviceStatus[] = ["dikembalikan_mora"]
// Urutan baris "Stok akhir" dari snapshot bulanan
const SNAPSHOT_ORDER: DeviceStatus[] = [
  "gudang",
  "dibawa",
  "terjual",
  "aktif",
  "retur_pelanggan",
  "rusak",
  "dikembalikan_mora",
]

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

// Kartu statistik: label + ikon, angka besar, keterangan satu baris (DESIGN.md 5)
function StatCard({
  label,
  value,
  caption,
  icon: Icon,
  href,
  hint,
}: {
  label: string
  value: number
  caption: string
  icon: LucideIcon
  href?: string
  hint?: React.ReactNode
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-[13px] font-medium text-muted-foreground">
          {label}
          {hint ? <InfoHint label={label}>{hint}</InfoHint> : null}
        </span>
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
  const className = "flex flex-col gap-2 rounded-3xl border border-border bg-card p-5 outline-none md:p-6"
  // Kartu dengan hint tidak dijadikan tautan: tombol di dalam tautan tidak valid
  return href && !hint ? (
    <Link
      href={href}
      className={`${className} transition-colors hover:bg-tint/40 focus-visible:ring-2 focus-visible:ring-primary/30`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  )
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-ink">
          {title}
        </h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  )
}

async function Welcome() {
  const profile = await requireProfile("admin")
  return <span className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">Halo, {profile.full_name}</span>
}

// F-32, F-34: stok saat ini, arus periode, stok akhir bulan (snapshot), umur stok
async function DashboardBody({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requireProfile("admin")
  const sp = await searchParams
  const supabase = await createClient()
  // createClient() sudah memanggil io(): aman membaca jam di bawah ini
  const currentPeriod = `${todayWib().slice(0, 7)}-01`
  const period = periodFromParam(one(sp.periode)) ?? currentPeriod
  const { from, to } = periodBounds(period)
  const isPast = period < currentPeriod

  const movementCount = (type: "masuk" | "aktif" | "tarik" | "rusak") =>
    supabase
      .from("device_movements")
      .select("id", { count: "exact", head: true })
      .eq("type", type)
      .gte("created_at", from)
      .lt("created_at", to)

  const staleSetting = await supabase.from("app_settings").select("value").eq("key", "stale_device_days").maybeSingle()
  const staleDays = Math.max(1, Number.parseInt(staleSetting.data?.value ?? "", 10) || 7)

  const staleCutoff = daysAgoIso(staleDays)
  const [countsRes, reconRes, masukRes, soldRes, aktifRes, tarikRes, rusakRes, snapRes, staleRes, areaStock, noGpsRes] =
    await Promise.all([
      supabase.from("v_device_status_counts").select("status, total"),
      supabase.from("recon_issues").select("id", { count: "exact", head: true }).eq("status", "terbuka"),
      movementCount("masuk"),
      supabase
        .from("field_sales")
        .select("id", { count: "exact", head: true })
        .eq("sale_status", "aktif")
        .gte("sold_at", from)
        .lt("sold_at", to),
      movementCount("aktif"),
      movementCount("tarik"),
      movementCount("rusak"),
      isPast
        ? supabase.from("stock_snapshots").select("status, total, taken_at").eq("period", period)
        : Promise.resolve({ data: [] as { status: DeviceStatus; total: number; taken_at: string }[], error: null }),
      supabase
        .from("v_stale_devices")
        .select("serial_number, holder_name, dibawa_sejak", { count: "exact" })
        .lt("dibawa_sejak", staleCutoff)
        .order("dibawa_sejak")
        .limit(10),
      loadAreaStock(supabase, staleCutoff),
      // Pelanggan aktif tanpa koordinat (umumnya pelanggan lama), dihitung per area
      supabase
        .from("field_sales")
        .select("area_id, area:areas(name, sort_order)")
        .eq("sale_status", "aktif")
        .is("lat", null),
    ])

  if (countsRes.error) {
    return (
      <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
        Ringkasan stok gagal dimuat. Muat ulang halaman.
      </p>
    )
  }

  const counts = new Map(countsRes.data.map((r) => [r.status, r.total ?? 0]))
  const total = countsRes.data.reduce(
    (sum, r) => sum + (r.status && OUT_OF_STOCK.includes(r.status) ? 0 : (r.total ?? 0)),
    0
  )
  const openIssues = reconRes.count ?? 0
  const label = periodLabel(period)
  const snap = snapRes.data ?? []
  const snapCounts = new Map(snap.map((r) => [r.status, r.total]))
  const snapTotal = snap.reduce((s, r) => s + (OUT_OF_STOCK.includes(r.status) ? 0 : r.total), 0)
  const stale = staleRes.data ?? []
  const staleCount = staleRes.count ?? 0
  const noGpsByArea = new Map<string, { areaId: number | null; name: string; order: number; total: number }>()
  for (const r of noGpsRes.data ?? []) {
    const key = String(r.area_id ?? "none")
    const g = noGpsByArea.get(key) ?? {
      areaId: r.area_id,
      name: r.area?.name ?? "Tanpa area",
      order: r.area?.sort_order ?? Number.MAX_SAFE_INTEGER,
      total: 0,
    }
    g.total += 1
    noGpsByArea.set(key, g)
  }
  const noGps = [...noGpsByArea.values()].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, "id"))
  const noGpsTotal = noGps.reduce((s, g) => s + g.total, 0)

  return (
    <>
      <Form action="/admin/dashboard" className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="d-periode" className="text-[13px] font-medium text-muted-foreground">
            Periode
          </Label>
          <Input
            id="d-periode"
            name="periode"
            type="month"
            defaultValue={period.slice(0, 7)}
            key={period}
            max={currentPeriod.slice(0, 7)}
            className="w-48 tabular-nums"
          />
        </div>
        <Button type="submit" variant="outline">
          Tampilkan
        </Button>
        {period !== currentPeriod ? (
          <Button variant="ghost" render={<Link href="/admin/dashboard" />} nativeButton={false}>
            Bulan ini
          </Button>
        ) : null}
      </Form>

      <Section id="stok-kini" title="Stok saat ini" description="Keadaan sekarang, tidak ikut periode.">
        <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
          <StatCard
            label="Total modem"
            value={total}
            icon={Boxes}
            caption="Tanpa yang dikembalikan ke Mora"
            href="/admin/modem"
          />
          {STOCK_CARDS.map((c) => (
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
      </Section>

      <Section
        id="stok-area"
        title="Stok per area"
        description="Modem belum terjual per area, keadaan saat ini (tidak ikut periode). Klik area untuk rincian per sales dan SN."
      >
        {areaStock.error ? (
          <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
            Stok per area gagal dimuat. Muat ulang halaman.
          </p>
        ) : (
          <AreaStockTable rows={areaStock.rows} total={areaStock.total} staleDays={staleDays} />
        )}
      </Section>

      {noGpsRes.error ? (
        <p role="alert" className="rounded-3xl bg-danger p-5 text-danger-foreground">
          Data pelanggan tanpa GPS gagal dimuat. Muat ulang halaman.
        </p>
      ) : noGpsTotal > 0 ? (
        <Section
          id="tanpa-gps"
          title="Pelanggan belum ada GPS"
          description="Pelanggan aktif tanpa titik lokasi, umumnya pelanggan lama dari impor. Sales pemilik bisa melengkapinya."
        >
          <div className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 md:p-6">
            <p className="flex items-center gap-2 font-medium text-ink">
              <MapPinOff className="size-5 text-muted-foreground" />
              <span>
                Pelanggan belum ada GPS: <span className="tabular-nums">{formatNumber(noGpsTotal)}</span>
              </span>
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
              {noGps.map((g) => (
                <li key={g.areaId ?? "none"} className="flex items-center justify-between gap-2 px-4 py-3">
                  {g.areaId ? (
                    <Link
                      href={`/admin/peta?area=${g.areaId}`}
                      className="text-ink outline-none hover:underline focus-visible:underline"
                    >
                      {g.name}
                    </Link>
                  ) : (
                    <span className="text-ink">{g.name}</span>
                  )}
                  <span className="text-sm text-muted-foreground">
                    <span className="font-medium text-ink tabular-nums">{formatNumber(g.total)}</span> pelanggan
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      ) : null}

      <Section id="arus" title={`Arus ${label}`} description="Kejadian selama periode, dihitung per tanggal WIB.">
        <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-5">
          <StatCard label="Masuk" value={masukRes.count ?? 0} icon={PackagePlus} caption="Diterima ke gudang" />
          <StatCard
            label="Terjual (input sales)"
            value={soldRes.count ?? 0}
            icon={CircleDollarSign}
            caption="Penjualan yang diinput sales"
            hint={
              <>
                Dihitung dari tanggal sales menginput penjualan di aplikasi. Penjualan yang dibatalkan tidak dihitung.
                Berbeda dengan <strong>Total ACT</strong> di Laporan Performa, yang memakai tanggal aktivasi dari
                laporan MyRepublic.
              </>
            }
          />
          <StatCard
            label="Aktif"
            value={aktifRes.count ?? 0}
            icon={BadgeCheck}
            caption="Cocok di laporan MyRepublic"
            hint="Modem yang berubah menjadi Aktif saat laporan MyRepublic diimpor di periode ini. Tanggalnya tanggal impor, bukan tanggal aktivasi."
          />
          <StatCard label="Retur" value={tarikRes.count ?? 0} icon={RotateCcw} caption="Ditarik dari pelanggan" />
          <StatCard label="Rusak" value={rusakRes.count ?? 0} icon={Ban} caption="Ditandai rusak" />
        </div>
      </Section>

      {isPast && snap.length > 0 ? (
        <Section
          id="stok-akhir"
          title={`Stok akhir ${label}`}
          description={`Snapshot otomatis ${formatDateTime(snap[0].taken_at)}.`}
        >
          <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-4">
            <StatCard label="Total modem" value={snapTotal} icon={Boxes} caption="Tanpa yang dikembalikan ke Mora" />
            {SNAPSHOT_ORDER.map((s) => (
              <StatCard
                key={s}
                label={DEVICE_STATUS_LABEL[s]}
                value={snapCounts.get(s) ?? 0}
                icon={STOCK_CARDS.find((c) => c.status === s)?.icon ?? (s === "aktif" ? BadgeCheck : CircleDollarSign)}
                caption={`Per akhir ${label}`}
              />
            ))}
          </div>
        </Section>
      ) : null}

      <Section
        id="umur-stok"
        title="Umur stok"
        description={`Modem dibawa sales lebih dari ${staleDays} hari tanpa terjual.`}
      >
        {staleCount === 0 ? (
          <p className="rounded-3xl border border-border bg-card p-5 text-muted-foreground">
            Tidak ada modem yang tertahan di sales.
          </p>
        ) : (
          <div className="flex flex-col gap-3 rounded-3xl border border-border bg-warning p-5 md:p-6">
            <p className="flex items-center gap-2 font-medium text-warning-foreground">
              <Clock className="size-5" />
              <span>
                <span className="tabular-nums">{formatNumber(staleCount)}</span> modem tertahan di sales
                {staleCount > stale.length ? ` (${stale.length} terlama)` : ""}
              </span>
            </p>
            <ul className="flex flex-col divide-y divide-border rounded-2xl bg-card">
              {stale.map((d) => (
                <li key={d.serial_number} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                  <Link
                    href={`/admin/modem/${encodeURIComponent(d.serial_number ?? "")}`}
                    className="font-mono text-ink tabular-nums outline-none hover:underline focus-visible:underline"
                  >
                    {d.serial_number}
                  </Link>
                  <span className="text-sm text-muted-foreground">
                    {d.holder_name} · sejak {formatDate(d.dibawa_sejak)} ·{" "}
                    <span className="font-medium text-danger-foreground tabular-nums">
                      {d.dibawa_sejak ? daysSince(d.dibawa_sejak) : "-"} hari
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              className="w-fit bg-card"
              render={<Link href="/admin/laporan/sales#umur-stok" />}
              nativeButton={false}
            >
              Lihat semua di laporan <ArrowRight />
            </Button>
          </div>
        )}
      </Section>
    </>
  )
}

function BodySkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-16 w-72 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 md:gap-6 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-40 rounded-3xl" />
        ))}
      </div>
    </div>
  )
}

export default function AdminDashboardPage({ searchParams }: PageProps<"/admin/dashboard">) {
  return (
    <>
      {/* Kartu sambutan: teks + Scan modem + gambar modem kecil (DESIGN.md 7) */}
      <section className="relative flex items-center gap-4 overflow-hidden rounded-3xl border border-border bg-card p-5 md:p-6">
        <div className="relative z-10 flex flex-1 flex-col items-start gap-3">
          <Suspense fallback={<Skeleton className="h-8 w-56 rounded-full" />}>
            <Welcome />
          </Suspense>
          <p className="max-w-xl text-muted-foreground">
            Ringkasan stok modem MyRepublic Air. Scan SN untuk langsung melihat status dan riwayat modem.
          </p>
          <ScanLookup hero />
        </div>
        <div
          aria-hidden="true"
          className="relative hidden h-36 w-36 shrink-0 items-center justify-center sm:flex md:h-40 md:w-40"
        >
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

      <Suspense fallback={<BodySkeleton />}>
        <DashboardBody searchParams={searchParams} />
      </Suspense>
    </>
  )
}
