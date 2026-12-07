"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Inbox } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/form/field"
import { SnScanner, type ScanFlash } from "@/components/sn-scanner"
import { feedbackError, feedbackSuccess } from "@/lib/feedback"
import { formatNumber } from "@/lib/format"
import { snField } from "@/lib/validations/po"
import { receiveReturn, type ReceivedReturn } from "../actions"
import type { PendingRequest } from "./types"
import { usePanelActive } from "./panel-active"

type Received = ReceivedReturn & { key: number }

export function ReturnPanel({ requests }: { requests: PendingRequest[] }) {
  const router = useRouter()
  const active = usePanelActive()
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string>()
  const [flash, setFlash] = React.useState<ScanFlash>(null)
  const [received, setReceived] = React.useState<Received[]>([])
  const keyRef = React.useRef(0)

  function fail(message: string) {
    feedbackError()
    setFlash({ key: ++keyRef.current, ok: false })
    setError(message)
  }

  async function onScan(code: string) {
    const parsed = snField.safeParse(code)
    if (!parsed.success) return fail(parsed.error.issues[0].message)
    setBusy(true)
    setError(undefined)
    const r = await receiveReturn({ code: parsed.data, note })
    setBusy(false)
    if (!r.ok || !r.data) {
      return fail((!r.ok && (r.fieldErrors?.note?.[0] ?? r.fieldErrors?.code?.[0])) || r.message || "Retur gagal disimpan.")
    }
    feedbackSuccess()
    setFlash({ key: ++keyRef.current, ok: true })
    setNote("")
    setReceived((prev) => [{ ...r.data!, key: keyRef.current }, ...prev].slice(0, 200))
    router.refresh()
  }

  return (
    <div className="grid items-start gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="flex flex-col gap-4 md:gap-6">
        <section aria-label="Scan modem retur" className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5 md:p-6">
          <Field id="return-note" label="Catatan (opsional)" hint="Contoh: kondisi baik, dus lengkap. Dikosongkan setelah tiap scan.">
            <Input
              id="return-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              disabled={busy}
              placeholder="Kondisi modem saat diterima"
            />
          </Field>
          <SnScanner
            label="SN modem yang dikembalikan"
            hint="Scan SN fisik saat barang diterima. Status modem kembali Gudang dan pemegangnya kosong."
            placeholder="Contoh: 323961966677"
            submitLabel="Terima"
            onSubmit={onScan}
            disabled={!active}
            busy={busy}
            flash={flash}
            error={error}
          />
        </section>

        {received.length > 0 ? (
          <section aria-label="Retur diterima sesi ini" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-ink">Diterima sesi ini</h2>
              <Badge variant="success">{formatNumber(received.length)} modem</Badge>
            </div>
            <ol className="flex max-h-[360px] flex-col divide-y divide-border overflow-y-auto">
              {received.map((r) => (
                <li key={r.key} className="flex items-start gap-3 py-2.5">
                  <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success-foreground" />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="font-mono text-sm text-ink tabular-nums break-all">{r.sn}</span>
                    <span className="text-[13px] text-muted-foreground">
                      Dari {r.holder}
                      {r.requested ? "" : " · tanpa pengajuan retur"}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="retur-menunggu" className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6">
        <div className="flex items-center justify-between gap-2">
          <h2 id="retur-menunggu" className="text-lg font-semibold tracking-tight text-ink">
            Pengajuan retur
          </h2>
          <Badge variant={requests.length ? "warning" : "neutral"}>{formatNumber(requests.length)} menunggu</Badge>
        </div>
        {requests.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center text-muted-foreground">
            <Inbox className="size-8" aria-hidden="true" />
            <p>Tidak ada pengajuan retur. Pengajuan dari sales akan muncul di sini.</p>
          </div>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                <span className="font-mono text-sm font-medium text-ink tabular-nums break-all">{r.sn}</span>
                <span className="text-[13px] text-muted-foreground">
                  {r.from} · {r.createdAt}
                </span>
                {r.note ? <span className="text-[13px] text-ink">“{r.note}”</span> : null}
              </li>
            ))}
          </ul>
        )}
        {requests.length > 0 ? (
          <p className="text-[13px] text-muted-foreground">
            Pengajuan selesai setelah SN fisiknya discan di kolom sebelah.
          </p>
        ) : null}
      </section>
    </div>
  )
}
