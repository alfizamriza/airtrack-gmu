import { ImageOff, MapPin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format"
import { periodLabel } from "@/lib/performance"
import {
  INCOMPLETE_LABEL,
  isIncomplete,
  MATCH_STATUS_LABEL,
  NO_SALES_LABEL,
  MATCH_STATUS_VARIANT,
  OWNERSHIP_LABEL,
  SALE_CHANNEL_LABEL,
  type MatchStatus,
  type SaleChannel,
  type OwnershipType,
  type SaleStatus,
} from "@/lib/sale"
import { CancelSaleDialog } from "./cancel-sale-dialog"

// Kolom penjualan untuk SaleCard (detail modem dan detail pelanggan)
export const SALE_SELECT =
  "id, customer_name, customer_phone, nik_last4, address, village, ownership_type, match_status, sale_status, cancel_reason, sold_at, lat, lng, gps_accuracy_m, location_manual, photo_house_path, photo_device_path, fab_no, is_legacy, sale_channel, agent_name, plan:plans(name), area:areas(name), sales:profiles!field_sales_sales_id_fkey(full_name, sales_agent_code), subscription:subscriptions!field_sales_fab_no_fkey(order_status, activation_date, plan, sales_agent_code, sales_agent_name)"

export type SaleRow = {
  id: number
  customer_name: string
  customer_phone: string | null
  nik_last4: string | null
  address: string | null
  village: string | null
  ownership_type: OwnershipType
  match_status: MatchStatus
  sale_status: SaleStatus
  cancel_reason: string | null
  sold_at: string
  lat: number | null
  lng: number | null
  gps_accuracy_m: number | null
  location_manual: boolean
  photo_house_path: string | null
  photo_device_path: string | null
  fab_no: string | null
  is_legacy: boolean
  sale_channel: SaleChannel
  agent_name: string | null
  subscription: {
    order_status: string | null
    activation_date: string | null
    plan: string | null
    sales_agent_code: string | null
    sales_agent_name: string | null
  } | null
  plan: { name: string } | null
  area: { name: string } | null
  sales: { full_name: string; sales_agent_code: string | null } | null
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

function Photo({ url, label }: { url: string | undefined; label: string }) {
  if (!url) {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-1 rounded-2xl bg-neutral text-center text-[13px] text-neutral-foreground">
        <ImageOff className="size-5" aria-hidden="true" />
        {label} tidak tersedia
      </div>
    )
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex flex-col gap-1 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      {/* Signed URL Supabase (kedaluwarsa 10 menit): tidak lewat next/image */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={label} loading="lazy" className="aspect-square w-full rounded-2xl object-cover" />
      <span className="text-[13px] text-muted-foreground group-hover:text-ink">{label}</span>
    </a>
  )
}

export type BillingRow = {
  period: string
  service_status: string | null
  invoice_status: string | null
  invoice_amount: number | null
  payment_amount: number | null
  cpe_status: string | null
}

// Status layanan / tagihan dari laporan: hijau kalau aman, kuning kalau perlu perhatian
function serviceVariant(v: string | null): "success" | "warning" | "neutral" {
  if (!v) return "neutral"
  return /^activ/i.test(v) ? "success" : "warning"
}
function invoiceVariant(v: string | null): "success" | "warning" | "neutral" {
  if (!v) return "neutral"
  return v.toUpperCase() === "PAID" ? "success" : "warning"
}

// Data dari laporan MyRepublic untuk FAB penjualan ini
function ReportInfo({ sale, billing }: { sale: SaleRow; billing?: BillingRow }) {
  const sub = sale.subscription
  if (!sale.fab_no) {
    return (
      <p className="rounded-2xl bg-tint p-4 text-sm text-muted-foreground">
        Belum cocok dengan laporan MyRepublic. Data langganan dan tagihan muncul setelah SN ini ada di laporan yang
        diimpor.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-tint p-4">
      <h3 className="text-[13px] font-medium text-muted-foreground">Laporan MyRepublic</h3>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <Row label="FAB No">
          <span className="font-mono tabular-nums">{sale.fab_no}</span>
        </Row>
        <Row label="Status order">{sub?.order_status ?? "-"}</Row>
        <Row label="Tanggal aktivasi">
          <span className="tabular-nums">{formatDate(sub?.activation_date)}</span>
        </Row>
        <Row label="Sales di laporan">
          {sub?.sales_agent_name ?? "-"}
          {sub?.sales_agent_code ? (
            <span className="ml-1 font-mono text-[13px] text-muted-foreground">{sub.sales_agent_code}</span>
          ) : null}
        </Row>
      </dl>
      {billing ? (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <span className="text-[13px] font-medium text-muted-foreground">Tagihan {periodLabel(billing.period)}</span>
          <div className="flex flex-wrap gap-2">
            <Badge variant={serviceVariant(billing.service_status)}>Layanan: {billing.service_status ?? "-"}</Badge>
            <Badge variant={invoiceVariant(billing.invoice_status)}>Tagihan: {billing.invoice_status ?? "-"}</Badge>
            {billing.cpe_status ? <Badge variant="tint">{billing.cpe_status}</Badge> : null}
          </div>
          <span className="text-[13px] text-muted-foreground tabular-nums">
            Tagihan {formatRupiah(billing.invoice_amount)} · dibayar {formatRupiah(billing.payment_amount)}
          </span>
        </div>
      ) : (
        <p className="border-t border-border pt-3 text-[13px] text-muted-foreground">Belum ada data tagihan bulanan.</p>
      )}
    </div>
  )
}

// Info penjualan di detail modem (admin). Foto dibuka lewat signed URL dari server.
export function SaleCard({
  sale,
  sn,
  photoUrls,
  billing,
  canCancel,
}: {
  sale: SaleRow
  sn: string
  photoUrls: Map<string, string>
  billing?: BillingRow
  canCancel: boolean
}) {
  const cancelled = sale.sale_status === "dibatalkan"
  const salesName = sale.sales?.full_name ?? NO_SALES_LABEL

  return (
    <section
      aria-label={`Penjualan ke ${sale.customer_name}`}
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Penjualan</h2>
        <span className="flex flex-wrap gap-2">
          {isIncomplete(sale) ? <Badge variant="warning">{INCOMPLETE_LABEL}</Badge> : null}
          {cancelled ? (
            <Badge variant="neutral">Dibatalkan</Badge>
          ) : (
            <Badge variant={MATCH_STATUS_VARIANT[sale.match_status]}>{MATCH_STATUS_LABEL[sale.match_status]}</Badge>
          )}
        </span>
      </div>

      {cancelled && sale.cancel_reason ? (
        <p className="rounded-xl bg-neutral px-3.5 py-2.5 text-sm text-neutral-foreground">
          Alasan batal: {sale.cancel_reason}
        </p>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <Row label="Pelanggan">{sale.customer_name}</Row>
        <Row label="HP/WA">
          {sale.customer_phone ? (
            <a href={`tel:${sale.customer_phone}`} className="font-mono tabular-nums text-primary-strong hover:underline">
              {sale.customer_phone}
            </a>
          ) : (
            "-"
          )}
        </Row>
        <Row label="Alamat">
          {sale.address ?? "-"}
          {sale.village ? `, ${sale.village}` : ""}
          {sale.area ? <span className="block text-[13px] text-muted-foreground">{sale.area.name}</span> : null}
        </Row>
        <Row label="Paket">
          {sale.plan?.name ?? "-"} · {OWNERSHIP_LABEL[sale.ownership_type]}
        </Row>
        {/* Pilihan kanal sudah disembunyikan dari form jual; hanya data lama yang bertanda agen */}
        {sale.sale_channel === "agen" ? (
          <Row label="Cara penjualan">
            {SALE_CHANNEL_LABEL[sale.sale_channel]}
            {sale.agent_name ? ` · ${sale.agent_name}` : null}
          </Row>
        ) : null}
        <Row label="Sales">
          {salesName}
          {sale.sales?.sales_agent_code ? (
            <span className="ml-1 font-mono text-[13px] text-muted-foreground">{sale.sales.sales_agent_code}</span>
          ) : null}
        </Row>
        <Row label={sale.is_legacy ? "Tanggal aktivasi (pelanggan lama)" : "Tanggal jual"}>
          <span className="tabular-nums">{formatDateTime(sale.sold_at)}</span>
        </Row>
        {sale.nik_last4 ? (
          <Row label="NIK (4 digit akhir)">
            <span className="font-mono tabular-nums">{sale.nik_last4}</span>
          </Row>
        ) : null}
        <Row label="Lokasi">
          {sale.lat == null || sale.lng == null ? (
            <span className="text-muted-foreground">Belum ada GPS</span>
          ) : (
            <>
          <a
            href={`https://www.google.com/maps?q=${sale.lat},${sale.lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <MapPin className="size-4" /> Buka peta
          </a>
          <span className="block text-[13px] text-muted-foreground">
            {sale.location_manual
              ? "Titik digeser manual di peta"
              : sale.gps_accuracy_m != null
                ? `GPS, akurasi ±${Math.round(sale.gps_accuracy_m)} m`
                : "GPS"}
          </span>
            </>
          )}
        </Row>
      </dl>

      <ReportInfo sale={sale} billing={billing} />

      <div className="grid grid-cols-2 gap-3">
        <Photo url={sale.photo_house_path ? photoUrls.get(sale.photo_house_path) : undefined} label="Foto rumah" />
        <Photo
          url={sale.photo_device_path ? photoUrls.get(sale.photo_device_path) : undefined}
          label="Foto modem terpasang"
        />
      </div>

      {canCancel ? (
        <div className="flex justify-end">
          <CancelSaleDialog saleId={sale.id} sn={sn} customerName={sale.customer_name} salesName={salesName} />
        </div>
      ) : null}
    </section>
  )
}
