"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { CheckCircle2, Loader2, LocateFixed, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field, FormMessage } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import type { PhotoValue } from "@/components/form/photo-input"
import { useServerForm } from "@/hooks/use-server-form"
import { uploadFieldPhoto } from "@/lib/photo"
import { completeCustomerSchema } from "@/lib/validations/customer"
import type { Location } from "@/app/sales/jual/_components/draft"
import { StepLocation, isLocationReady } from "@/app/sales/jual/_components/step-location"
import { EMPTY_SLOT, StepPhotos, type PhotoSlot } from "@/app/sales/jual/_components/step-photos"
import { completeCustomer } from "@/app/sales/pelanggan/[id]/lengkapi/actions"

export type CompleteCustomerInitial = {
  id: number
  customer_name: string
  customer_phone: string | null
  address: string | null
  village: string | null
  hasLocation: boolean
  hasHousePhoto: boolean
  hasDevicePhoto: boolean
}

type Which = "house" | "device"

function Existing({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={
        ok ? "flex items-center gap-2 text-success-foreground" : "flex items-center gap-2 text-muted-foreground"
      }
    >
      {ok ? <CheckCircle2 className="size-4" /> : <X className="size-4" />}
      {label}
    </span>
  )
}

// Lengkapi data pelanggan lama (sales pemilik dan admin). Aturan GPS sama dengan form jual.
// Isian yang dibiarkan kosong tidak menghapus data yang sudah ada.
export function CompleteCustomerForm({
  initial,
  userId,
  maxAccuracy,
  backHref,
  sales,
}: {
  initial: CompleteCustomerInitial
  userId: string
  maxAccuracy: number
  backHref: string
  // Hanya admin: pilihan sales aktif + sales sekarang (null = belum ada)
  sales?: { options: Option[]; current: string | null }
}) {
  const router = useRouter()
  const [name, setName] = React.useState(initial.customer_name)
  const [phone, setPhone] = React.useState(initial.customer_phone ?? "")
  const [address, setAddress] = React.useState(initial.address ?? "")
  const [village, setVillage] = React.useState(initial.village ?? "")
  const [salesId, setSalesId] = React.useState(sales?.current ?? "")
  // GPS hanya dinyalakan setelah ditekan, supaya membuka halaman tidak langsung meminta izin lokasi
  const [locating, setLocating] = React.useState(false)
  const [location, setLocation] = React.useState<Location | null>(null)
  const [house, setHouse] = React.useState<PhotoSlot>(EMPTY_SLOT)
  const [device, setDevice] = React.useState<PhotoSlot>(EMPTY_SLOT)
  const [localError, setLocalError] = React.useState<string>()

  const options = React.useMemo(
    () => ({
      onSuccess: () => {
        router.push(backHref)
        router.refresh()
      },
    }),
    [router, backHref]
  )
  const { submit, errors, message, pending } = useServerForm(completeCustomerSchema, completeCustomer, options)

  const setSlot = (which: Which, fn: (s: PhotoSlot) => PhotoSlot) => (which === "house" ? setHouse(fn) : setDevice(fn))

  async function upload(which: Which, preview: PhotoValue) {
    setSlot(which, () => ({ preview, path: null, uploading: true }))
    try {
      const path = await uploadFieldPhoto(preview.file, userId, which === "house" ? "rumah" : "modem")
      setSlot(which, (s) => (s.preview === preview ? { ...s, path, uploading: false } : s))
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Foto gagal diunggah. Coba lagi."
      setSlot(which, (s) => (s.preview === preview ? { ...s, uploading: false, error: msg } : s))
    }
  }

  function onPick(which: Which, v: PhotoValue | null) {
    if (!v) return setSlot(which, () => EMPTY_SLOT)
    void upload(which, v)
  }

  function onRetry(which: Which) {
    const slot = which === "house" ? house : device
    if (slot.preview) void upload(which, slot.preview)
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLocalError(undefined)
    if (house.uploading || device.uploading) return setLocalError("Tunggu foto selesai diunggah.")
    if ((house.preview && !house.path) || (device.preview && !device.path)) {
      return setLocalError("Ada foto yang gagal diunggah. Tekan Unggah ulang atau hapus fotonya.")
    }
    if (locating && !isLocationReady(location, maxAccuracy)) {
      return setLocalError(
        `Lokasi belum siap (akurasi harus ≤ ${maxAccuracy} m atau geser penanda). Tunggu, atau tekan Batal ambil lokasi.`
      )
    }
    submit({
      id: initial.id,
      customer_name: name,
      customer_phone: phone,
      address,
      village,
      location:
        locating && location
          ? {
              lat: location.lat,
              lng: location.lng,
              gps_accuracy: location.accuracy,
              location_manual: location.manual,
            }
          : null,
      photo_house_path: house.path ?? "",
      photo_device_path: device.path ?? "",
      sales_id: sales && salesId !== (sales.current ?? "") ? salesId : "",
    })
  }

  const busy = pending || house.uploading || device.uploading

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-5">
      {sales ? (
        <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Sales</h2>
          <Field
            id="cc-sales"
            label="Sales pemegang"
            hint={
              sales.current
                ? "Ganti hanya kalau pelanggan dipegang sales lain. Follow-up terjadwal ikut pindah."
                : "Pelanggan ini belum punya sales. Pilih sales yang memegangnya."
            }
            error={errors?.sales_id?.[0]}
          >
            <SelectField
              id="cc-sales"
              name="sales_id"
              options={sales.options}
              value={salesId}
              onValueChange={setSalesId}
              placeholder="Pilih sales"
              invalid={!!errors?.sales_id}
            />
          </Field>
        </section>
      ) : null}

      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Data pelanggan</h2>
        <Field
          id="cc-name"
          label="Nama lengkap"
          hint="Nama dari laporan tersamar. Ganti dengan nama asli pelanggan."
          error={errors?.customer_name?.[0]}
        >
          <Input
            id="cc-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            autoComplete="off"
            autoCapitalize="words"
            aria-invalid={!!errors?.customer_name}
          />
        </Field>
        <Field id="cc-phone" label="Nomor HP/WA" hint="Contoh: 081234567890." error={errors?.customer_phone?.[0]}>
          <Input
            id="cc-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            aria-invalid={!!errors?.customer_phone}
          />
        </Field>
        <Field
          id="cc-address"
          label="Alamat"
          hint="Jalan, nomor, dusun. Saat ini berisi kota dari laporan."
          error={errors?.address?.[0]}
        >
          <Textarea
            id="cc-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={3}
            maxLength={300}
            aria-invalid={!!errors?.address}
          />
        </Field>
        <Field id="cc-village" label="Desa/kecamatan" error={errors?.village?.[0]}>
          <Input
            id="cc-village"
            value={village}
            onChange={(e) => setVillage(e.target.value)}
            maxLength={100}
            autoComplete="off"
            aria-invalid={!!errors?.village}
          />
        </Field>
      </section>

      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Lokasi rumah</h2>
          <Existing ok={initial.hasLocation} label={initial.hasLocation ? "GPS sudah ada" : "GPS belum ada"} />
        </div>
        {locating ? (
          <>
            <StepLocation value={location} onChange={setLocation} maxAccuracy={maxAccuracy} />
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setLocating(false)
                setLocation(null)
              }}
            >
              Batal ambil lokasi
            </Button>
          </>
        ) : (
          <Button type="button" variant="outline" onClick={() => setLocating(true)}>
            <LocateFixed /> {initial.hasLocation ? "Perbarui lokasi" : "Ambil lokasi"}
          </Button>
        )}
        <p className="text-[13px] text-muted-foreground">
          Ambil lokasi saat berada di rumah pelanggan. Setelah tersimpan, pelanggan tampil sebagai titik di peta.
        </p>
      </section>

      <section className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold tracking-tight text-ink">Foto</h2>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            <Existing
              ok={initial.hasHousePhoto}
              label={initial.hasHousePhoto ? "Foto rumah ada" : "Foto rumah belum ada"}
            />
            <Existing
              ok={initial.hasDevicePhoto}
              label={initial.hasDevicePhoto ? "Foto modem ada" : "Foto modem belum ada"}
            />
          </div>
          <p className="text-[13px] text-muted-foreground">Ambil foto baru hanya kalau belum ada atau perlu diganti.</p>
        </div>
        <StepPhotos house={house} device={device} onPick={onPick} onRetry={onRetry} disabled={pending} />
      </section>

      {localError ? (
        <p role="alert" className="rounded-xl bg-danger px-3.5 py-2.5 text-sm text-danger-foreground">
          {localError}
        </p>
      ) : null}
      <FormMessage message={message} />

      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          disabled={pending}
          onClick={() => router.push(backHref)}
        >
          Batal
        </Button>
        <Button type="submit" className="flex-1" disabled={busy}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Simpan
        </Button>
      </div>
    </form>
  )
}
