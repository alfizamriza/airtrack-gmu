import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ChevronLeft, Contact, Router } from "lucide-react"
import { requireProfile } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { formatDateTime } from "@/lib/format"
import { TICKET_CATEGORY_LABEL, TICKET_STATUS_LABEL, TICKET_STATUS_VARIANT, ticketAgeDays } from "@/lib/customer"
import {
  ESCALATION_SALE_COLUMNS,
  ESCALATION_TICKET_COLUMNS,
  cpeLightText,
  escalationText,
  speedtestText,
  toEscalationData,
} from "@/lib/escalation"
import { PHOTO_BUCKET } from "@/lib/photo"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { CopyButton } from "@/components/copy-button"
import { DeviceStatusBadge } from "@/components/device-status-badge"
import { FollowupHistory, type FollowupItem } from "@/components/customer/customer-history"
import { SwapDialog } from "./_components/swap-dialog"
import { TicketActions } from "./_components/ticket-actions"

export const metadata: Metadata = { title: "Detail keluhan" }

function Photo({ url, label }: { url: string | undefined; label: string }) {
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="w-fit overflow-hidden rounded-2xl border border-border outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- signed URL sementara dari Supabase Storage */}
      <img src={url} alt={label} className="max-h-60 w-auto object-contain" />
    </a>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-medium text-muted-foreground">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  )
}

function photoPaths(t: {
  photo_path: string | null
  cpe_light_photo_path: string | null
  speedtest_photo_path: string | null
  webgui_photo_path: string | null
}): string[] {
  return [t.photo_path, t.cpe_light_photo_path, t.speedtest_photo_path, t.webgui_photo_path].filter(
    (p): p is string => !!p
  )
}

async function TicketDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireProfile("admin")
  const { id: raw } = await params
  const id = Number(raw)
  if (!Number.isInteger(id) || id <= 0) notFound()
  const supabase = await createClient()

  const { data: t } = await supabase
    .from("tickets")
    .select(
      `id, status, photo_path, cpe_light_photo_path, speedtest_photo_path, webgui_photo_path, admin_note, reopen_count, reported_by_customer, reporter_name, reporter_phone, created_at, updated_at, resolved_at, ${ESCALATION_TICKET_COLUMNS}, creator:profiles!tickets_created_by_fkey(full_name, role), ticket_device:devices!tickets_device_id_fkey(serial_number), field_sale:field_sales!tickets_field_sale_id_fkey(id, customer_phone, sale_status, ${ESCALATION_SALE_COLUMNS}, sales:profiles!field_sales_sales_id_fkey(full_name))` as const
    )
    .eq("id", id)
    .maybeSingle()
  if (!t) notFound()

  const [followRes, settingRes, signedRes] = await Promise.all([
    supabase
      .from("followups")
      .select(
        "id, type, status, due_at, result, channel, rating, notes, done_at, contacted_at, next_followup_at, assignee:profiles!followups_assigned_to_fkey(full_name)"
      )
      .eq("ticket_id", id)
      .order("due_at", { ascending: false })
      .order("id", { ascending: false }),
    supabase.from("app_settings").select("value").eq("key", "ticket_overdue_days").maybeSingle(),
    photoPaths(t).length
      ? supabase.storage.from(PHOTO_BUCKET).createSignedUrls(photoPaths(t), 600)
      : Promise.resolve({ data: [] }),
  ])

  const followups: FollowupItem[] = (followRes.data ?? []).map(({ assignee, ...f }) => ({
    ...f,
    assignee: assignee?.full_name ?? null,
  }))
  const overdueDays = Math.max(1, Number.parseInt(settingRes.data?.value ?? "", 10) || 3)
  const days = ticketAgeDays(t.created_at, t.resolved_at)
  const overdue = t.status !== "selesai" && days > overdueDays
  const fs = t.field_sale
  const currentDevice = fs.device
  const urls = new Map<string, string>()
  for (const x of signedRes.data ?? []) if (x.path && x.signedUrl) urls.set(x.path, x.signedUrl)
  const urlOf = (path: string | null) => (path ? urls.get(path) : undefined)
  const esc = toEscalationData(t, fs)
  const escText = escalationText(1, esc)
  const canSwap =
    t.status !== "selesai" &&
    fs.sale_status === "aktif" &&
    !!currentDevice &&
    (currentDevice.status === "terjual" || currentDevice.status === "aktif")

  return (
    <>
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-2">
          <Link
            href="/admin/keluhan"
            className="inline-flex w-fit items-center gap-1 rounded-full text-sm text-muted-foreground outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30"
          >
            <ChevronLeft className="size-4" /> Keluhan
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            {TICKET_CATEGORY_LABEL[t.category]} <span className="font-mono text-muted-foreground">#{t.id}</span>
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={TICKET_STATUS_VARIANT[t.status]}>{TICKET_STATUS_LABEL[t.status]}</Badge>
            <Badge variant={overdue ? "danger" : "neutral"} className="tabular-nums">
              {t.status === "selesai"
                ? `Selesai dalam ${days} hari`
                : days === 0
                  ? "Dibuat hari ini"
                  : `Terbuka ${days} hari`}
            </Badge>
            {t.reopen_count > 0 ? <Badge variant="warning">Dibuka lagi {t.reopen_count}×</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <TicketActions id={t.id} status={t.status} adminNote={t.admin_note ?? ""} />
          {canSwap && currentDevice ? (
            <SwapDialog
              ticketId={t.id}
              oldSn={currentDevice.serial_number}
              salesName={fs.sales?.full_name ?? "sales pemilik pelanggan"}
              userId={me.id}
            />
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4 md:gap-6">
          <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
            <h2 className="text-lg font-semibold tracking-tight text-ink">Keluhan</h2>
            <p className="whitespace-pre-line text-ink">{t.description}</p>
            <Photo url={urlOf(t.photo_path)} label="Foto keluhan" />
            {t.admin_note ? (
              <div className="rounded-2xl bg-tint p-4">
                <span className="text-[13px] font-medium text-muted-foreground">Catatan admin</span>
                <p className="text-ink">{t.admin_note}</p>
              </div>
            ) : null}
            <dl className="grid gap-3 sm:grid-cols-2">
              <Row label="Dibuat">
                <span className="tabular-nums">{formatDateTime(t.created_at)}</span>
                {t.reported_by_customer ? (
                  <span className="block text-[13px] text-muted-foreground">
                    dilaporkan pelanggan: {t.reporter_name} ·{" "}
                    <a
                      href={`tel:${t.reporter_phone}`}
                      className="font-mono text-primary-strong tabular-nums hover:underline"
                    >
                      {t.reporter_phone}
                    </a>
                  </span>
                ) : t.creator ? (
                  <span className="block text-[13px] text-muted-foreground">
                    oleh {t.creator.full_name}
                    {t.creator.role === "admin" ? " (admin)" : ""}
                  </span>
                ) : null}
              </Row>
              <Row label={t.resolved_at ? "Selesai" : "Terakhir diubah"}>
                <span className="tabular-nums">{formatDateTime(t.resolved_at ?? t.updated_at)}</span>
              </Row>
              {t.ticket_device && t.ticket_device.serial_number !== currentDevice?.serial_number ? (
                <Row label="SN saat keluhan">
                  <span className="font-mono tabular-nums">{t.ticket_device.serial_number}</span>
                </Row>
              ) : null}
            </dl>
          </section>
          <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-ink">Data eskalasi</h2>
              <CopyButton
                text={escText}
                label="Salin template eskalasi"
                successMessage="Template eskalasi disalin. Tempel di grup WhatsApp MyRepublic."
              />
            </div>
            <dl className="grid gap-4">
              <Row label="Indikator lampu CPE">{cpeLightText(esc.cpeLights, esc.cpeLightOther)}</Row>
              <Photo url={urlOf(t.cpe_light_photo_path)} label="Foto lampu CPE" />
              <Row label="Hasil speedtest">{speedtestText(esc)}</Row>
              <Photo url={urlOf(t.speedtest_photo_path)} label="Screenshot speedtest" />
              <Row label="Hasil cek Web GUI">{esc.webguiNote?.trim() || "Belum dilakukan/dilampirkan"}</Row>
              <Photo url={urlOf(t.webgui_photo_path)} label="Screenshot Web GUI" />
            </dl>
            {[t.cpe_light_photo_path, t.speedtest_photo_path, t.webgui_photo_path].some(Boolean) ? (
              <p className="text-[13px] text-muted-foreground">
                Foto tidak ikut tersalin. Buka foto, simpan, lalu lampirkan di grup.
              </p>
            ) : null}
            <details className="rounded-2xl bg-tint p-4">
              <summary className="cursor-pointer text-sm font-medium text-ink">Pratinjau teks</summary>
              <pre className="mt-3 font-sans text-sm whitespace-pre-wrap text-ink">{escText}</pre>
            </details>
          </section>
          <FollowupHistory items={followups} />
        </div>

        <section className="flex h-fit flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Pelanggan</h2>
          <dl className="grid gap-3">
            <Row label="Nama">{fs.customer_name}</Row>
            <Row label="HP/WA">
              {fs.customer_phone ? (
                <a
                  href={`tel:${fs.customer_phone}`}
                  className="font-mono text-primary-strong tabular-nums hover:underline"
                >
                  {fs.customer_phone}
                </a>
              ) : (
                "-"
              )}
            </Row>
            <Row label="Alamat">
              {fs.address ?? "-"}
              {fs.village ? `, ${fs.village}` : ""}
              {fs.area ? <span className="block text-[13px] text-muted-foreground">{fs.area.name}</span> : null}
            </Row>
            <Row label="Sales">{fs.sales?.full_name ?? "-"}</Row>
            <Row label="Modem sekarang">
              {currentDevice ? (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-mono tabular-nums">{currentDevice.serial_number}</span>
                  <DeviceStatusBadge status={currentDevice.status} />
                </span>
              ) : (
                "-"
              )}
            </Row>
          </dl>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" render={<Link href={`/admin/pelanggan/${fs.id}`} />} nativeButton={false}>
              <Contact /> Detail pelanggan
            </Button>
            {currentDevice ? (
              <Button
                variant="outline"
                render={<Link href={`/admin/modem/${encodeURIComponent(currentDevice.serial_number)}`} />}
                nativeButton={false}
              >
                <Router /> Modem
              </Button>
            ) : null}
          </div>
          {fs.sale_status !== "aktif" ? (
            <p className="text-sm text-muted-foreground">Penjualan sudah dibatalkan. Tukar unit tidak tersedia.</p>
          ) : null}
        </section>
      </div>
    </>
  )
}

export default function AdminTicketDetailPage({ params }: PageProps<"/admin/keluhan/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-20 w-full rounded-3xl" />
          <div className="grid gap-4 lg:grid-cols-2">
            <Skeleton className="h-[420px] rounded-3xl" />
            <Skeleton className="h-[420px] rounded-3xl" />
          </div>
        </div>
      }
    >
      <TicketDetail params={params} />
    </Suspense>
  )
}
