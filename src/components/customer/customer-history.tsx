import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { formatDate, formatDateTime } from "@/lib/format"
import {
  FOLLOWUP_CHANNEL_LABEL,
  FOLLOWUP_RESULT_LABEL,
  FOLLOWUP_TYPE_LABEL,
  PICKUP_STATUS_LABEL,
  PICKUP_STATUS_VARIANT,
  TICKET_CATEGORY_LABEL,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_VARIANT,
  type FollowupChannel,
  type FollowupResult,
  type FollowupStatus,
  type FollowupType,
  type PickupStatus,
  type TicketCategory,
  type TicketStatus,
} from "@/lib/customer"

export type FollowupItem = {
  id: number
  type: FollowupType
  status: FollowupStatus
  due_at: string
  result: FollowupResult | null
  channel: FollowupChannel | null
  rating: number | null
  notes: string | null
  done_at: string | null
  contacted_at: string | null
  next_followup_at: string | null
  assignee?: string | null
}

export type TicketItem = {
  id: number
  category: TicketCategory
  status: TicketStatus
  description: string
  admin_note: string | null
  reopen_count: number
  created_at: string
  resolved_at: string | null
}

export type PickupItem = {
  id: number
  status: PickupStatus
  reason: string
  note: string | null
  scheduled_at: string | null
  picked_at: string | null
  hold_until: string | null
  created_at: string
  assignee?: string | null
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl border border-border bg-card p-5 md:p-6">
      <h2 className="text-lg font-semibold tracking-tight text-ink">
        {title} <span className="text-muted-foreground tabular-nums">({count})</span>
      </h2>
      {children}
    </section>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>
}

// F-40: riwayat follow-up per pelanggan
export function FollowupHistory({ items }: { items: FollowupItem[] }) {
  return (
    <Section title="Follow-up" count={items.length}>
      {items.length === 0 ? (
        <Empty>Belum ada follow-up.</Empty>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {items.map((f) => (
            <li key={f.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-ink">{FOLLOWUP_TYPE_LABEL[f.type]}</span>
                {f.status === "terjadwal" ? (
                  <Badge variant="warning">Terjadwal {formatDate(f.due_at)}</Badge>
                ) : f.result ? (
                  <Badge variant={f.result === "tidak_respon" || f.result === "belum_bisa" ? "neutral" : "success"}>
                    {FOLLOWUP_RESULT_LABEL[f.result]}
                  </Badge>
                ) : (
                  <Badge variant="neutral">Ditutup</Badge>
                )}
                {f.rating ? (
                  <span className="text-[13px] text-muted-foreground tabular-nums">Rating {f.rating}/5</span>
                ) : null}
              </div>
              {f.notes ? <p className="text-sm text-ink">{f.notes}</p> : null}
              <p className="text-[13px] text-muted-foreground">
                {[
                  f.done_at
                    ? `Dicatat ${formatDateTime(f.done_at)}`
                    : f.contacted_at
                      ? `Dihubungi ${formatDateTime(f.contacted_at)}`
                      : `Jatuh tempo ${formatDate(f.due_at)}`,
                  f.channel ? FOLLOWUP_CHANNEL_LABEL[f.channel] : null,
                  f.next_followup_at ? `berikutnya ${formatDate(f.next_followup_at)}` : null,
                  f.assignee ?? null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

// F-47: riwayat tiket keluhan. hrefBase (admin): tiap tiket tertaut ke detailnya.
export function TicketHistory({ items, hrefBase }: { items: TicketItem[]; hrefBase?: string }) {
  return (
    <Section title="Keluhan" count={items.length}>
      {items.length === 0 ? (
        <Empty>Belum ada keluhan.</Empty>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {items.map((t) => (
            <li key={t.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-2">
                {hrefBase ? (
                  <Link
                    href={`${hrefBase}/${t.id}`}
                    className="rounded font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-primary/30"
                  >
                    {TICKET_CATEGORY_LABEL[t.category]} #{t.id}
                  </Link>
                ) : (
                  <span className="font-medium text-ink">{TICKET_CATEGORY_LABEL[t.category]}</span>
                )}
                <Badge variant={TICKET_STATUS_VARIANT[t.status]}>{TICKET_STATUS_LABEL[t.status]}</Badge>
                {t.reopen_count > 0 ? (
                  <span className="text-[13px] text-muted-foreground tabular-nums">Dibuka lagi {t.reopen_count}×</span>
                ) : null}
              </div>
              <p className="text-sm text-ink">{t.description}</p>
              {t.admin_note ? <p className="text-sm text-muted-foreground">Catatan admin: {t.admin_note}</p> : null}
              <p className="text-[13px] text-muted-foreground">
                Dibuat {formatDateTime(t.created_at)}
                {t.resolved_at ? ` · selesai ${formatDateTime(t.resolved_at)}` : null}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}

export function PickupHistory({ items }: { items: PickupItem[] }) {
  if (items.length === 0) return null
  return (
    <Section title="Penarikan modem" count={items.length}>
      <ol className="flex flex-col divide-y divide-border">
        {items.map((p) => (
          <li key={p.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={PICKUP_STATUS_VARIANT[p.status]}>{PICKUP_STATUS_LABEL[p.status]}</Badge>
              <span className="text-sm text-ink">{p.reason}</span>
            </div>
            {p.note ? <p className="text-sm text-muted-foreground">{p.note}</p> : null}
            <p className="text-[13px] text-muted-foreground">
              {[
                `Masuk daftar ${formatDate(p.created_at)}`,
                p.scheduled_at ? `jadwal ${formatDate(p.scheduled_at)}` : null,
                p.assignee ? `petugas ${p.assignee}` : null,
                p.picked_at ? `ditarik ${formatDateTime(p.picked_at)}` : null,
                p.status === "batal" && p.hold_until ? `ditahan s/d ${formatDate(p.hold_until)}` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </li>
        ))}
      </ol>
    </Section>
  )
}
