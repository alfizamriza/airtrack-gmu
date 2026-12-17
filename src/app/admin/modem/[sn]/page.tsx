import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BadgeCheck,
  Building2,
  CircleDollarSign,
  MapPin,
  PackagePlus,
  RotateCcw,
  SearchX,
  ShieldCheck,
  Truck,
  Undo2,
  UserRoundCog,
  type LucideIcon,
} from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { DEVICE_STATUS_LABEL, MOVEMENT_LABEL, type MovementType } from "@/lib/device-status"
import { formatDate, formatDateTime } from "@/lib/format"
import { normalizeSn } from "@/lib/imei"
import { Button } from "@/components/ui/button"
import { DeviceStatusBadge } from "@/components/device-status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { PHOTO_BUCKET } from "@/lib/photo"
import { MarkDamagedDialog } from "./_components/mark-damaged-dialog"
import { RecordPickupDialog } from "./_components/record-pickup-dialog"
import { SALE_SELECT, SaleCard, type BillingRow, type SaleRow } from "./_components/sale-card"

export const metadata: Metadata = { title: "Detail modem" }

const MOVEMENT_ICON: Record<MovementType, LucideIcon> = {
  masuk: PackagePlus,
  keluar: Truck,
  transfer: ArrowRight,
  retur: Undo2,
  terjual: CircleDollarSign,
  batal_jual: RotateCcw,
  aktif: BadgeCheck,
  tarik: RotateCcw,
  cek_layak: ShieldCheck,
  rusak: Ban,
  pindah_pelanggan: UserRoundCog,
  kembali_mora: Building2,
}

function InfoItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

function NotFoundCard({ code }: { code: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
      <span className="flex size-11 items-center justify-center rounded-full bg-neutral text-neutral-foreground">
        <SearchX className="size-5" />
      </span>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Modem tidak ditemukan</h1>
        <p className="text-muted-foreground">
          Tidak ada modem dengan SN atau IMEI <span className="font-mono text-ink">{code || "-"}</span>. Periksa lagi
          kodenya, atau cari sebagian SN di Data Modem.
        </p>
      </div>
      <Link
        href={`/admin/modem?q=${encodeURIComponent(code)}`}
        className="rounded-full text-sm font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        Cari di Data Modem
      </Link>
    </div>
  )
}

async function ModemDetail({ params }: { params: Promise<{ sn: string }> }) {
  const profile = await requireProfile("admin")
  const { sn: rawSn } = await params
  const code = normalizeSn(decodeURIComponent(rawSn))
  const supabase = await createClient()

  const select =
    "id, serial_number, imei, status, created_at, updated_at, holder:profiles!devices_holder_id_fkey(id, full_name, sales_agent_code), material:materials(material_code, name), batch:stock_batches(id, po_number, received_at)"

  const { data: device } = await supabase.from("devices").select(select).eq("serial_number", code).maybeSingle()

  // Hasil scan bisa berupa IMEI: cari lewat IMEI lalu arahkan ke URL SN yang benar
  if (!device && /^\d{15}$/.test(code)) {
    const byImei = await supabase.from("devices").select("serial_number").eq("imei", code).maybeSingle()
    if (byImei.data) redirect(`/admin/modem/${encodeURIComponent(byImei.data.serial_number)}`)
  }
  if (!device) return <NotFoundCard code={code} />

  const [{ data: movements, error: movError }, { data: salesData }] = await Promise.all([
    supabase
      .from("device_movements")
      .select(
        "id, type, from_status, to_status, note, photo_path, lat, lng, created_at, actor:profiles!device_movements_actor_id_fkey(full_name), from_user:profiles!device_movements_from_user_id_fkey(full_name), to_user:profiles!device_movements_to_user_id_fkey(full_name)"
      )
      .eq("device_id", device.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase.from("field_sales").select(SALE_SELECT).eq("device_id", device.id).order("sold_at", { ascending: false }),
  ])
  const sales: SaleRow[] = salesData ?? []

  // Tagihan terbaru per FAB dari laporan bulanan
  const fabs = [...new Set(sales.map((s) => s.fab_no).filter((f): f is string => !!f))]
  const billings = new Map<string, BillingRow>()
  if (fabs.length) {
    const { data: bills } = await supabase
      .from("monthly_billings")
      .select("fab_no, period, service_status, invoice_status, invoice_amount, payment_amount, cpe_status")
      .in("fab_no", fabs)
      .order("period", { ascending: false })
    for (const b of bills ?? []) if (!billings.has(b.fab_no)) billings.set(b.fab_no, b)
  }

  // Foto di bucket privat: signed URL 10 menit (NF-06)
  const photoPaths = [
    ...sales.flatMap((s) => [s.photo_house_path, s.photo_device_path].filter((p): p is string => !!p)),
    ...(movements ?? []).flatMap((m) => (m.photo_path ? [m.photo_path] : [])),
  ]
  const photoUrls = new Map<string, string>()
  if (photoPaths.length) {
    const { data: signed } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(photoPaths, 600)
    for (const s of signed ?? []) if (s.path && s.signedUrl) photoUrls.set(s.path, s.signedUrl)
  }
  const canMarkDamaged = ["gudang", "dibawa", "retur_pelanggan"].includes(device.status)
  // Modem di pelanggan yang ternyata sudah ditarik tanpa lewat sales
  const activeSale = sales.find((s) => s.sale_status === "aktif")
  const canRecordPickup = (device.status === "aktif" || device.status === "terjual") && !!activeSale

  return (
    <>
      <div className="flex flex-col gap-3">
        <Link
          href="/admin/modem"
          className="flex w-fit items-center gap-1 rounded-full text-sm font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
        >
          <ArrowLeft className="size-4" /> Data modem
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-mono text-2xl font-semibold tracking-tight text-ink tabular-nums break-all md:text-3xl">
            {device.serial_number}
          </h1>
          <DeviceStatusBadge status={device.status} />
          {canMarkDamaged || canRecordPickup ? (
            <div className="ml-auto flex flex-wrap gap-2">
              {canRecordPickup ? (
                <RecordPickupDialog
                  sn={device.serial_number}
                  userId={profile.id}
                  customerName={activeSale?.customer_name ?? null}
                />
              ) : null}
              {device.status === "retur_pelanggan" ? (
                <Button render={<Link href="/admin/distribusi?tab=mora" />} nativeButton={false}>
                  <Building2 /> Kembalikan ke Mora
                </Button>
              ) : null}
              {canMarkDamaged ? (
                <MarkDamagedDialog
                  sn={device.serial_number}
                  userId={profile.id}
                  holderName={device.holder?.full_name ?? null}
                />
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 md:gap-6">
          <section aria-label="Info modem" className="rounded-3xl border border-border bg-card p-5 md:p-6">
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
              <InfoItem label="Status">{DEVICE_STATUS_LABEL[device.status]}</InfoItem>
              <InfoItem label="Pemegang">
                {device.holder ? (
                  <>
                    {device.holder.full_name}
                    {device.holder.sales_agent_code ? (
                      <span className="ml-1 font-mono text-[13px] text-muted-foreground">
                        {device.holder.sales_agent_code}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <span className="text-muted-foreground">Tanpa pemegang</span>
                )}
              </InfoItem>
              <InfoItem label="IMEI">
                <span className="font-mono tabular-nums">{device.imei ?? "-"}</span>
              </InfoItem>
              <InfoItem label="Material">
                {device.material ? (
                  <>
                    {device.material.name}
                    <span className="ml-1 font-mono text-[13px] text-muted-foreground">
                      {device.material.material_code}
                    </span>
                  </>
                ) : (
                  "-"
                )}
              </InfoItem>
              <InfoItem label="Batch PO">
                {device.batch ? (
                  <Link
                    href={`/admin/po/${device.batch.id}`}
                    className="rounded font-mono text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {device.batch.po_number}
                  </Link>
                ) : (
                  "-"
                )}
                {device.batch ? (
                  <span className="block text-[13px] text-muted-foreground">
                    Diterima {formatDate(device.batch.received_at)}
                  </span>
                ) : null}
              </InfoItem>
              <InfoItem label="Terdaftar">
                <span className="tabular-nums">{formatDateTime(device.created_at)}</span>
              </InfoItem>
            </dl>
          </section>
          {sales.map((s) => (
            <SaleCard
              key={s.id}
              sale={s}
              sn={device.serial_number}
              photoUrls={photoUrls}
              billing={s.fab_no ? billings.get(s.fab_no) : undefined}
              canCancel={s.sale_status === "aktif" && device.status === "terjual"}
            />
          ))}
        </div>

        <section
          aria-labelledby="riwayat"
          className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <h2 id="riwayat" className="text-lg font-semibold tracking-tight text-ink">
            Riwayat perpindahan
          </h2>
          {movError ? (
            <p role="alert" className="text-danger-foreground">
              Riwayat gagal dimuat. Muat ulang halaman.
            </p>
          ) : !movements?.length ? (
            <p className="text-muted-foreground">Belum ada riwayat.</p>
          ) : (
            <ol className="flex flex-col">
              {movements.map((m, i) => {
                const Icon = MOVEMENT_ICON[m.type]
                const last = i === movements.length - 1
                return (
                  <li key={m.id} className="relative flex gap-4 pb-6 last:pb-0">
                    {!last ? (
                      <span aria-hidden="true" className="absolute top-11 bottom-0 left-[21px] w-0.5 bg-border" />
                    ) : null}
                    <span
                      className={
                        i === 0
                          ? "flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                          : "flex size-11 shrink-0 items-center justify-center rounded-full bg-tint text-primary-strong"
                      }
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-1 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="font-medium text-ink">{MOVEMENT_LABEL[m.type]}</span>
                        <time dateTime={m.created_at} className="text-[13px] text-muted-foreground tabular-nums">
                          {formatDateTime(m.created_at)}
                        </time>
                      </div>
                      <span className="text-sm text-muted-foreground">oleh {m.actor?.full_name ?? "sistem"}</span>
                      {m.from_user || m.to_user ? (
                        <span className="text-sm text-ink">
                          {m.from_user?.full_name ?? "Gudang"} <ArrowRight className="inline size-4 align-[-3px]" />{" "}
                          {m.to_user?.full_name ?? "Gudang"}
                        </span>
                      ) : null}
                      {m.from_status || m.to_status ? (
                        <span className="text-[13px] text-muted-foreground">
                          Status: {m.from_status ? DEVICE_STATUS_LABEL[m.from_status] : "baru"} →{" "}
                          {m.to_status ? DEVICE_STATUS_LABEL[m.to_status] : "-"}
                        </span>
                      ) : null}
                      {m.type === "masuk" && device.batch ? (
                        <span className="text-[13px] text-muted-foreground">Batch PO {device.batch.po_number}</span>
                      ) : m.note ? (
                        <span className="text-[13px] text-muted-foreground">{m.note}</span>
                      ) : null}
                      {m.photo_path && photoUrls.get(m.photo_path) ? (
                        <a
                          href={photoUrls.get(m.photo_path)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-fit rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photoUrls.get(m.photo_path)}
                            alt={`Foto ${MOVEMENT_LABEL[m.type].toLowerCase()}`}
                            loading="lazy"
                            className="size-24 rounded-xl object-cover"
                          />
                        </a>
                      ) : null}
                      {m.lat != null && m.lng != null ? (
                        <a
                          href={`https://www.google.com/maps?q=${m.lat},${m.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex w-fit items-center gap-1 rounded text-[13px] font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                        >
                          <MapPin className="size-4" /> Lihat lokasi
                        </a>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </section>
      </div>
    </>
  )
}

export default function ModemDetailPage({ params }: PageProps<"/admin/modem/[sn]">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-72 rounded-full" />
          <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
            <Skeleton className="h-80 rounded-3xl" />
            <Skeleton className="h-96 rounded-3xl" />
          </div>
        </div>
      }
    >
      <ModemDetail params={params} />
    </Suspense>
  )
}
