import { ImageOff, MapPin } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { formatDateTime } from "@/lib/format"
import {
  MATCH_STATUS_LABEL,
  MATCH_STATUS_VARIANT,
  OWNERSHIP_LABEL,
  type MatchStatus,
  type OwnershipType,
  type SaleStatus,
} from "@/lib/sale"
import { CancelSaleDialog } from "./cancel-sale-dialog"

export type SaleRow = {
  id: number
  customer_name: string
  customer_phone: string
  nik_last4: string | null
  address: string
  village: string | null
  ownership_type: OwnershipType
  match_status: MatchStatus
  sale_status: SaleStatus
  cancel_reason: string | null
  sold_at: string
  lat: number
  lng: number
  gps_accuracy_m: number | null
  location_manual: boolean
  photo_house_path: string
  photo_device_path: string
  fab_no: string | null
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

// Info penjualan di detail modem (admin). Foto dibuka lewat signed URL dari server.
export function SaleCard({
  sale,
  sn,
  photoUrls,
  canCancel,
}: {
  sale: SaleRow
  sn: string
  photoUrls: Map<string, string>
  canCancel: boolean
}) {
  const cancelled = sale.sale_status === "dibatalkan"
  const salesName = sale.sales?.full_name ?? "sales"

  return (
    <section
      aria-label={`Penjualan ke ${sale.customer_name}`}
      className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Penjualan</h2>
        {cancelled ? (
          <Badge variant="neutral">Dibatalkan</Badge>
        ) : (
          <Badge variant={MATCH_STATUS_VARIANT[sale.match_status]}>{MATCH_STATUS_LABEL[sale.match_status]}</Badge>
        )}
      </div>

      {cancelled && sale.cancel_reason ? (
        <p className="rounded-xl bg-neutral px-3.5 py-2.5 text-sm text-neutral-foreground">
          Alasan batal: {sale.cancel_reason}
        </p>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <Row label="Pelanggan">{sale.customer_name}</Row>
        <Row label="HP/WA">
          <a href={`tel:${sale.customer_phone}`} className="font-mono tabular-nums text-primary-strong hover:underline">
            {sale.customer_phone}
          </a>
        </Row>
        <Row label="Alamat">
          {sale.address}
          {sale.village ? `, ${sale.village}` : ""}
          {sale.area ? <span className="block text-[13px] text-muted-foreground">{sale.area.name}</span> : null}
        </Row>
        <Row label="Paket">
          {sale.plan?.name ?? "-"} · {OWNERSHIP_LABEL[sale.ownership_type]}
        </Row>
        <Row label="Sales">
          {salesName}
          {sale.sales?.sales_agent_code ? (
            <span className="ml-1 font-mono text-[13px] text-muted-foreground">{sale.sales.sales_agent_code}</span>
          ) : null}
        </Row>
        <Row label="Tanggal jual">
          <span className="tabular-nums">{formatDateTime(sale.sold_at)}</span>
        </Row>
        {sale.nik_last4 ? (
          <Row label="NIK (4 digit akhir)">
            <span className="font-mono tabular-nums">{sale.nik_last4}</span>
          </Row>
        ) : null}
        {sale.fab_no ? (
          <Row label="FAB No">
            <span className="font-mono tabular-nums">{sale.fab_no}</span>
          </Row>
        ) : null}
        <Row label="Lokasi">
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
        </Row>
      </dl>

      <div className="grid grid-cols-2 gap-3">
        <Photo url={photoUrls.get(sale.photo_house_path)} label="Foto rumah" />
        <Photo url={photoUrls.get(sale.photo_device_path)} label="Foto modem terpasang" />
      </div>

      {canCancel ? (
        <div className="flex justify-end">
          <CancelSaleDialog saleId={sale.id} sn={sn} customerName={sale.customer_name} salesName={salesName} />
        </div>
      ) : null}
    </section>
  )
}
