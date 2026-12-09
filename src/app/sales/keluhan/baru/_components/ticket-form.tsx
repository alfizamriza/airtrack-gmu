"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { ScanLine, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Field } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import { SnScanner } from "@/components/sn-scanner"
import { TicketFormBase } from "@/components/ticket/ticket-form-base"
import { normalizeSn } from "@/lib/imei"
import { uploadFieldPhoto } from "@/lib/photo"
import { createTicket } from "../../actions"

export type TicketCustomer = { id: number; name: string; sn: string; address: string }

// F-41: sales memilih pelanggannya (atau scan SN modemnya), lalu mengisi keluhan
export function TicketForm({
  customers,
  initialId,
  userId,
}: {
  customers: TicketCustomer[]
  initialId: number | null
  userId: string
}) {
  const router = useRouter()
  const [customerId, setCustomerId] = React.useState(initialId ? String(initialId) : "")
  const [scanning, setScanning] = React.useState(false)
  const [scanError, setScanError] = React.useState<string>()

  if (customers.length === 0) {
    return (
      <p className="rounded-3xl border border-border bg-card p-5 text-center text-muted-foreground">
        Belum ada pelanggan aktif. Keluhan hanya bisa dibuat untuk pelanggan Anda.
      </p>
    )
  }

  const options: Option[] = customers.map((c) => ({ value: String(c.id), label: `${c.name} · ${c.sn}` }))
  const selected = customers.find((c) => String(c.id) === customerId)

  return (
    <TicketFormBase
      customerId={customerId ? Number(customerId) : null}
      placeholderPath={`${userId}/contoh.jpg`}
      upload={(file, prefix) => uploadFieldPhoto(file, userId, prefix)}
      send={createTicket}
      onSent={(message) => {
        toast.success(message)
        router.push(`/sales/pelanggan/${customerId}`)
      }}
      renderTop={({ errors, clearError, pending }) => {
        function onScan(code: string) {
          const sn = normalizeSn(code)
          const match = customers.find((c) => normalizeSn(c.sn) === sn)
          if (!match) {
            setScanError(`SN ${sn} bukan modem pelanggan Anda.`)
            return
          }
          setScanError(undefined)
          setCustomerId(String(match.id))
          clearError("field_sale_id")
          setScanning(false)
        }
        return (
          <div className="flex flex-col gap-2">
            <Field id="t-customer" label="Pelanggan" error={errors.field_sale_id}>
              <SelectField
                id="t-customer"
                name="field_sale_id"
                options={options}
                value={customerId}
                onValueChange={(v) => {
                  setCustomerId(v)
                  clearError("field_sale_id")
                }}
                invalid={!!errors.field_sale_id}
                placeholder="Pilih pelanggan"
                disabled={pending}
              />
            </Field>
            {selected ? <p className="text-[13px] text-muted-foreground">{selected.address}</p> : null}
            {scanning ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-tint p-3">
                <SnScanner
                  label="Scan SN modem pelanggan"
                  placeholder="Contoh: 323961966677"
                  submitLabel="Cari"
                  onSubmit={onScan}
                  error={scanError}
                  autoFocus={false}
                />
                <Button variant="ghost" onClick={() => setScanning(false)}>
                  <X /> Tutup scan
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setScanning(true)} disabled={pending}>
                <ScanLine /> Cari lewat scan SN
              </Button>
            )}
          </div>
        )
      }}
    />
  )
}
