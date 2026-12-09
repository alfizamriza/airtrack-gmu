"use client"

import * as React from "react"
import { CheckCircle2, MessageCircleWarning, SearchX } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/form/field"
import { SnScanner } from "@/components/sn-scanner"
import { TicketFormBase, type TicketErrors } from "@/components/ticket/ticket-form-base"
import { normalizeSn } from "@/lib/imei"
import { PHOTO_BUCKET } from "@/lib/photo-bucket"
import { ensureCompressed } from "@/lib/photo"
import { createClient } from "@/lib/supabase/client"
import { normalizePhone } from "@/lib/validations/sale"
import { lookupCustomer, requestPhotoUpload, submitCustomerTicket, type LookupResult } from "../actions"

type Found = Extract<LookupResult, { found: true }>
type Step =
  | { kind: "sn" }
  | { kind: "not-customer"; sn: string }
  | { kind: "form"; sn: string; customer: Found }
  | { kind: "sent"; message: string }

// Path contoh yang lolos validasi foto sebelum foto benar-benar diunggah
const PLACEHOLDER_PATH = "00000000-0000-0000-0000-000000000000/contoh.jpg"
const NOT_CUSTOMER = "not_customer"

function Card({ children }: { children: React.ReactNode }) {
  return <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">{children}</section>
}

// /lapor: pelanggan memasukkan SN modem, lalu mengisi form keluhan yang sama dengan sales
export function CustomerReport() {
  const [step, setStep] = React.useState<Step>({ kind: "sn" })
  const [lookupError, setLookupError] = React.useState<string>()
  const [looking, startLookup] = React.useTransition()
  const [name, setName] = React.useState("")
  const [phone, setPhone] = React.useState("")
  const [website, setWebsite] = React.useState("")
  const [contactErrors, setContactErrors] = React.useState<TicketErrors>({})

  function onSn(code: string) {
    const sn = normalizeSn(code)
    setLookupError(undefined)
    startLookup(async () => {
      const r = await lookupCustomer({ sn })
      if (!r.ok) {
        setLookupError(r.fieldErrors?.sn?.[0] ?? r.message ?? "Pengecekan gagal. Coba lagi.")
        return
      }
      if (!r.data?.found) setStep({ kind: "not-customer", sn })
      else setStep({ kind: "form", sn, customer: r.data })
    })
  }

  if (step.kind === "sn") {
    return (
      <Card>
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Cek modem Anda</h2>
          <p className="text-sm text-muted-foreground">
            Scan atau ketik nomor SN (S/N) di stiker bagian bawah modem MyRepublic Air Anda.
          </p>
        </div>
        <SnScanner
          label="SN modem"
          placeholder="Contoh: 323961966677"
          submitLabel="Cek"
          onSubmit={onSn}
          busy={looking}
          disabled={looking}
          error={lookupError}
          autoFocus={false}
        />
      </Card>
    )
  }

  if (step.kind === "not-customer") {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-tint text-primary-strong">
            <SearchX className="size-6" />
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-ink">
            Kamu bukan pelanggan dari mitra Global Mandiri USK
          </h2>
          <p className="text-muted-foreground">Mari berlangganan bersama GMU.</p>
          <p className="text-[13px] text-muted-foreground">
            SN <span className="font-mono">{step.sn}</span> tidak terdaftar sebagai pelanggan GMU. Kalau SN sudah benar,
            hubungi sales yang memasang modem Anda.
          </p>
        </div>
        <Button variant="outline" onClick={() => setStep({ kind: "sn" })}>
          Cek SN lain
        </Button>
      </Card>
    )
  }

  if (step.kind === "sent") {
    return (
      <Card>
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-success text-success-foreground">
            <CheckCircle2 className="size-6" />
          </span>
          <h2 className="text-lg font-semibold tracking-tight text-ink">{step.message}</h2>
          <p className="text-muted-foreground">
            Tim GMU akan menangani keluhan Anda dan menghubungi lewat nomor WhatsApp yang Anda isi.
          </p>
        </div>
      </Card>
    )
  }

  const { sn, customer } = step

  async function upload(file: File, prefix: string): Promise<string> {
    const r = await requestPhotoUpload({ sn, prefix })
    if (!r.ok || !r.data) throw new Error(r.message === NOT_CUSTOMER ? "SN tidak terdaftar." : r.message)
    const { error } = await createClient()
      .storage.from(PHOTO_BUCKET)
      .uploadToSignedUrl(r.data.path, r.data.token, await ensureCompressed(file), { contentType: "image/jpeg" })
    if (error) throw new Error("Foto gagal diunggah. Periksa sinyal, lalu coba lagi.")
    return r.data.path
  }

  function validateContact(): boolean {
    const next: TicketErrors = {}
    if (name.trim().length < 2) next.reporter_name = "Tulis nama Anda."
    if (!/^08\d{8,12}$/.test(normalizePhone(phone))) {
      next.reporter_phone = "Nomor HP/WA tidak valid. Contoh: 081234567890."
    }
    setContactErrors(next)
    return Object.keys(next).length === 0
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-col gap-1">
          <span className="text-[13px] font-medium text-muted-foreground">Modem terdaftar</span>
          <span className="text-lg font-semibold text-ink">{customer.maskedName}</span>
          <span className="text-sm text-muted-foreground">
            SN <span className="font-mono">{sn}</span>
            {customer.areaName ? ` · ${customer.areaName}` : null}
          </span>
        </div>
        {customer.openTickets.length > 0 ? (
          <div className="flex flex-col gap-1 rounded-2xl bg-warning p-3 text-sm text-warning-foreground">
            <span className="flex items-center gap-2 font-medium">
              <MessageCircleWarning className="size-4" /> Keluhan yang sedang ditangani
            </span>
            {customer.openTickets.map((t, i) => (
              <span key={i}>
                {t.category}: {t.status}
              </span>
            ))}
          </div>
        ) : null}
        <Button variant="ghost" className="w-fit" onClick={() => setStep({ kind: "sn" })}>
          Bukan modem saya
        </Button>
      </Card>

      <TicketFormBase
        customerId={customer.fieldSaleId}
        placeholderPath={PLACEHOLDER_PATH}
        beforeSubmit={validateContact}
        upload={upload}
        send={async (input) => {
          // field_sale_id ikut terkirim tapi dibuang validasi server: pelanggan dikenali lewat SN
          const r = await submitCustomerTicket({
            ...input,
            sn,
            reporter_name: name,
            reporter_phone: phone,
            website,
          })
          if (!r.ok && r.message === NOT_CUSTOMER) setStep({ kind: "not-customer", sn })
          return r
        }}
        onSent={(message) => setStep({ kind: "sent", message: message ?? "Keluhan terkirim." })}
        renderTop={({ errors, pending }) => (
          <div className="flex flex-col gap-4">
            <Field id="l-name" label="Nama Anda" error={errors.reporter_name ?? contactErrors.reporter_name}>
              <Input
                id="l-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={100}
                autoComplete="name"
                autoCapitalize="words"
                aria-invalid={!!(errors.reporter_name ?? contactErrors.reporter_name)}
                disabled={pending}
              />
            </Field>
            <Field
              id="l-phone"
              label="Nomor HP/WA"
              hint="Kami menghubungi Anda lewat nomor ini."
              error={errors.reporter_phone ?? contactErrors.reporter_phone}
            >
              <Input
                id="l-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                inputMode="tel"
                autoComplete="tel"
                maxLength={20}
                placeholder="081234567890"
                aria-invalid={!!(errors.reporter_phone ?? contactErrors.reporter_phone)}
                disabled={pending}
              />
            </Field>
            {/* Jebakan bot: tidak terlihat dan tidak bisa difokus oleh manusia */}
            <input
              type="text"
              name="website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              className="sr-only"
            />
          </div>
        )}
      />
    </div>
  )
}
