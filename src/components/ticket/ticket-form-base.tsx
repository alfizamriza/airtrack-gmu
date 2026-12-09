"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { PhotoInput, type PhotoValue } from "@/components/form/photo-input"
import {
  CPE_LIGHTS,
  CPE_LIGHT_LABEL,
  TICKET_CATEGORIES,
  TICKET_CATEGORY_LABEL,
  type CpeLight,
  type TicketCategory,
} from "@/lib/customer"
import type { ActionResult } from "@/lib/action-result"
import { salesTicketSchema, type CreateTicketInput } from "@/lib/validations/ticket"

type Slot = "photo" | "light" | "speedtest" | "webgui"
const SLOT_FIELD: Record<Slot, "photo_path" | "cpe_light_photo_path" | "speedtest_photo_path" | "webgui_photo_path"> = {
  photo: "photo_path",
  light: "cpe_light_photo_path",
  speedtest: "speedtest_photo_path",
  webgui: "webgui_photo_path",
}
const SLOT_PREFIX: Record<Slot, string> = {
  photo: "keluhan",
  light: "lampu",
  speedtest: "speedtest",
  webgui: "webgui",
}
const SLOTS = Object.keys(SLOT_FIELD) as Slot[]
const EMPTY_PHOTOS: Record<Slot, null> = { photo: null, light: null, speedtest: null, webgui: null }

export type TicketErrors = Partial<Record<string, string>>
type Errors = TicketErrors

export type TicketTopContext = {
  errors: TicketErrors
  clearError: (key: string) => void
  pending: boolean
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <h2 className="font-semibold tracking-tight text-ink">{title}</h2>
      {hint ? <p className="text-[13px] text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

// F-41: isi keluhan (jenis, deskripsi, data eskalasi ke MyRepublic). Dipakai sales
// (/sales/keluhan/baru) dan pelanggan (/lapor); bagian atas (pilih pelanggan / kontak pelapor),
// cara unggah foto, dan cara kirim diberikan pemakai.
export function TicketFormBase({
  renderTop,
  customerId,
  placeholderPath,
  beforeSubmit,
  upload: uploadPhoto,
  send,
  onSent,
  submitLabel = "Kirim keluhan",
}: {
  renderTop: (ctx: TicketTopContext) => React.ReactNode
  customerId: number | null
  // Path foto contoh yang lolos validasi, dipakai sebelum foto benar-benar diunggah
  placeholderPath: string
  // Validasi tambahan milik pemakai; false = batal kirim
  beforeSubmit?: () => boolean
  upload: (file: File, prefix: string) => Promise<string>
  send: (input: CreateTicketInput) => Promise<ActionResult<unknown>>
  onSent: (message: string | undefined) => void
  submitLabel?: string
}) {
  const [category, setCategory] = React.useState<TicketCategory | "">("")
  const [description, setDescription] = React.useState("")
  const [lights, setLights] = React.useState<CpeLight[]>([])
  const [lightOther, setLightOther] = React.useState("")
  const [speedNote, setSpeedNote] = React.useState("")
  const [download, setDownload] = React.useState("")
  const [upload, setUpload] = React.useState("")
  const [ping, setPing] = React.useState("")
  const [webguiNote, setWebguiNote] = React.useState("")
  const [photos, setPhotos] = React.useState<Record<Slot, PhotoValue | null>>(EMPTY_PHOTOS)
  const [uploaded, setUploaded] = React.useState<Record<Slot, string | null>>(EMPTY_PHOTOS)
  const [errors, setErrors] = React.useState<Errors>({})
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  const slow = category === "lambat"

  function clearError(key: string) {
    setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e))
  }

  function changePhoto(slot: Slot, v: PhotoValue | null) {
    setPhotos((p) => ({ ...p, [slot]: v }))
    setUploaded((u) => ({ ...u, [slot]: null }))
    clearError(SLOT_FIELD[slot])
  }

  function toggleLight(l: CpeLight) {
    setLights((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]))
  }

  function buildInput(paths: Record<Slot, string>): CreateTicketInput {
    return {
      field_sale_id: customerId ?? 0,
      category: category as TicketCategory,
      description,
      photo_path: paths.photo,
      cpe_lights: CPE_LIGHTS.filter((l) => lights.includes(l)),
      cpe_light_other: lightOther,
      cpe_light_photo_path: paths.light,
      speedtest_note: speedNote,
      speedtest_download_mbps: download,
      speedtest_upload_mbps: upload,
      speedtest_ping_ms: ping,
      speedtest_photo_path: paths.speedtest,
      webgui_note: webguiNote,
      webgui_photo_path: paths.webgui,
    }
  }

  function submit() {
    setMessage(undefined)
    // Validasi sebelum unggah: foto yang dipilih diwakili path contoh yang sah
    const extraOk = beforeSubmit ? beforeSubmit() : true
    const placeholder = Object.fromEntries(SLOTS.map((s) => [s, photos[s] ? placeholderPath : ""])) as Record<
      Slot,
      string
    >
    const check = salesTicketSchema.safeParse({
      ...buildInput(placeholder),
      field_sale_id: customerId ?? undefined,
      category: category || undefined,
    })
    if (!check.success || !extraOk) {
      const next: Errors = {}
      for (const i of check.success ? [] : check.error.issues) next[String(i.path[0])] ??= i.message
      setErrors(next)
      return
    }
    setErrors({})

    startTransition(async () => {
      // Foto diunggah sekali; kalau simpan gagal, path yang sama dipakai lagi
      const paths: Record<Slot, string> = { photo: "", light: "", speedtest: "", webgui: "" }
      for (const s of SLOTS) {
        const file = photos[s]
        if (!file) continue
        let path = uploaded[s]
        if (!path) {
          try {
            path = await uploadPhoto(file.file, SLOT_PREFIX[s])
            const done = path
            setUploaded((u) => ({ ...u, [s]: done }))
          } catch (e) {
            setMessage(e instanceof Error ? e.message : "Foto gagal diunggah.")
            return
          }
        }
        paths[s] = path
      }
      const r = await send(buildInput(paths))
      if (r.ok) {
        onSent(r.message)
        return
      }
      const next: Errors = {}
      for (const [k, v] of Object.entries(r.fieldErrors ?? {})) next[k] = v?.[0]
      setErrors(next)
      setMessage(r.message)
    })
  }

  const chip = (checked: boolean) =>
    cn(
      "flex min-h-11 cursor-pointer items-center justify-center rounded-2xl border-2 px-3 py-2 text-center text-[15px] font-medium has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
      checked ? "border-primary bg-tint text-ink" : "border-border bg-card text-muted-foreground"
    )

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5">
        {renderTop({ errors, clearError, pending })}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Jenis keluhan</legend>
          <div className="grid grid-cols-2 gap-2">
            {TICKET_CATEGORIES.map((c) => (
              <label key={c} className={cn(chip(category === c), c === "lainnya" && "col-span-2")}>
                <input
                  type="radio"
                  name="category"
                  value={c}
                  checked={category === c}
                  onChange={() => {
                    setCategory(c)
                    clearError("category")
                    clearError("speedtest_photo_path")
                  }}
                  className="sr-only"
                  disabled={pending}
                />
                {TICKET_CATEGORY_LABEL[c]}
              </label>
            ))}
          </div>
          {errors.category ? <p className="text-[13px] text-destructive">{errors.category}</p> : null}
        </fieldset>

        <Field
          id="t-desc"
          label="Deskripsi"
          hint="Contoh: sudah 4 hari tidak bisa connect, sudah dicabut-pasang tetap sama."
          error={errors.description}
        >
          <Textarea
            id="t-desc"
            value={description}
            rows={4}
            maxLength={1000}
            onChange={(e) => setDescription(e.target.value)}
            aria-invalid={!!errors.description}
            disabled={pending}
          />
        </Field>
      </section>

      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5">
        <SectionTitle title="Indikator lampu CPE" hint="Pilih semua warna yang menyala." />
        <div className="grid grid-cols-3 gap-2">
          {CPE_LIGHTS.map((l) => (
            <label key={l} className={chip(lights.includes(l))}>
              <input
                type="checkbox"
                checked={lights.includes(l)}
                onChange={() => toggleLight(l)}
                className="sr-only"
                disabled={pending}
              />
              {CPE_LIGHT_LABEL[l]}
            </label>
          ))}
        </div>
        <Field id="t-light-other" label="Lainnya (opsional)" error={errors.cpe_light_other}>
          <Input
            id="t-light-other"
            value={lightOther}
            maxLength={100}
            onChange={(e) => setLightOther(e.target.value)}
            placeholder="Contoh: lampu sinyal hanya 1 bar"
            aria-invalid={!!errors.cpe_light_other}
            disabled={pending}
          />
        </Field>
        <PhotoInput
          id="t-photo-light"
          label="Foto lampu (opsional)"
          value={photos.light}
          onChange={(v) => changePhoto("light", v)}
          error={errors.cpe_light_photo_path}
          disabled={pending}
        />
      </section>

      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5">
        <SectionTitle
          title="Hasil speedtest"
          hint={
            slow
              ? "Wajib untuk keluhan lambat. Pastikan server Speedtest dipilih ke MyRepublic."
              : "Pastikan server Speedtest dipilih ke MyRepublic."
          }
        />
        <Field id="t-speed-note" label="Hasil" error={errors.speedtest_note}>
          <Textarea
            id="t-speed-note"
            value={speedNote}
            rows={2}
            maxLength={500}
            onChange={(e) => setSpeedNote(e.target.value)}
            placeholder="Contoh: fluktuatif 5–10 Mbps (server MyRepublic)"
            aria-invalid={!!errors.speedtest_note}
            disabled={pending}
          />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field id="t-dl" label="Download (Mbps)" error={errors.speedtest_download_mbps}>
            <Input
              id="t-dl"
              value={download}
              inputMode="decimal"
              onChange={(e) => setDownload(e.target.value)}
              className="tabular-nums"
              aria-invalid={!!errors.speedtest_download_mbps}
              disabled={pending}
            />
          </Field>
          <Field id="t-ul" label="Upload (Mbps)" error={errors.speedtest_upload_mbps}>
            <Input
              id="t-ul"
              value={upload}
              inputMode="decimal"
              onChange={(e) => setUpload(e.target.value)}
              className="tabular-nums"
              aria-invalid={!!errors.speedtest_upload_mbps}
              disabled={pending}
            />
          </Field>
          <Field id="t-ping" label="Ping (ms)" error={errors.speedtest_ping_ms}>
            <Input
              id="t-ping"
              value={ping}
              inputMode="numeric"
              onChange={(e) => setPing(e.target.value)}
              className="tabular-nums"
              aria-invalid={!!errors.speedtest_ping_ms}
              disabled={pending}
            />
          </Field>
        </div>
        <PhotoInput
          id="t-photo-speed"
          label={slow ? "Screenshot speedtest" : "Screenshot speedtest (opsional)"}
          value={photos.speedtest}
          onChange={(v) => changePhoto("speedtest", v)}
          error={errors.speedtest_photo_path}
          disabled={pending}
        />
      </section>

      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5">
        <SectionTitle title="Hasil cek Web GUI" hint="Kosongkan jika belum dicek." />
        <Field id="t-webgui" label="Hasil (opsional)" error={errors.webgui_note}>
          <Textarea
            id="t-webgui"
            value={webguiNote}
            rows={2}
            maxLength={500}
            onChange={(e) => setWebguiNote(e.target.value)}
            placeholder="Contoh: RSRP -115 dBm, SINR 2 dB"
            aria-invalid={!!errors.webgui_note}
            disabled={pending}
          />
        </Field>
        <PhotoInput
          id="t-photo-webgui"
          label="Screenshot Web GUI (opsional)"
          value={photos.webgui}
          onChange={(v) => changePhoto("webgui", v)}
          error={errors.webgui_photo_path}
          disabled={pending}
        />
      </section>

      <section className="flex flex-col gap-5 rounded-3xl border border-border bg-card p-5">
        <PhotoInput
          id="t-photo"
          label="Foto lain (opsional)"
          hint="Contoh: posisi modem di rumah pelanggan."
          value={photos.photo}
          onChange={(v) => changePhoto("photo", v)}
          error={errors.photo_path}
          disabled={pending}
        />
        <FormMessage message={message} />
        <Button size="lg" onClick={submit} disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          {submitLabel}
        </Button>
      </section>
    </div>
  )
}
