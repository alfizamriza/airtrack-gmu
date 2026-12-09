"use client"

import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Field } from "@/components/form/field"
import { SelectField, type Option } from "@/components/form/select-field"
import type { Customer } from "./draft"

export type CustomerErrors = Partial<Record<keyof Customer, string>>

// F-19 + F-48: data pelanggan, paket, sewa/beli
export function StepCustomer({
  value,
  onChange,
  errors,
  plans,
  areas,
}: {
  value: Customer
  onChange: (v: Customer) => void
  errors: CustomerErrors
  plans: Option[]
  areas: Option[]
}) {
  function set<K extends keyof Customer>(key: K, v: Customer[K]) {
    onChange({ ...value, [key]: v })
  }

  return (
    <div className="flex flex-col gap-4">
      <Field id="c-name" label="Nama lengkap" error={errors.customer_name}>
        <Input
          id="c-name"
          value={value.customer_name}
          onChange={(e) => set("customer_name", e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="next"
          aria-invalid={!!errors.customer_name}
        />
      </Field>
      <Field id="c-phone" label="Nomor HP/WA" error={errors.customer_phone} hint="Contoh: 081234567890">
        <Input
          id="c-phone"
          type="tel"
          inputMode="tel"
          value={value.customer_phone}
          onChange={(e) => set("customer_phone", e.target.value)}
          autoComplete="off"
          enterKeyHint="next"
          aria-invalid={!!errors.customer_phone}
        />
      </Field>
      <Field id="c-nik" label="4 digit terakhir NIK (opsional)" error={errors.nik_last4}>
        <Input
          id="c-nik"
          inputMode="numeric"
          maxLength={4}
          value={value.nik_last4}
          onChange={(e) => set("nik_last4", e.target.value.replace(/\D/g, ""))}
          autoComplete="off"
          className="w-32 font-mono tabular-nums"
          aria-invalid={!!errors.nik_last4}
        />
      </Field>
      <Field id="c-address" label="Alamat lengkap" error={errors.address} hint="Jalan, nomor rumah, dusun, patokan.">
        <Textarea
          id="c-address"
          value={value.address}
          maxLength={300}
          onChange={(e) => set("address", e.target.value)}
          aria-invalid={!!errors.address}
        />
      </Field>
      <Field id="c-village" label="Desa/kecamatan" error={errors.village}>
        <Input
          id="c-village"
          value={value.village}
          onChange={(e) => set("village", e.target.value)}
          autoComplete="off"
          autoCapitalize="words"
          aria-invalid={!!errors.village}
        />
      </Field>
      <Field id="c-area" label="Area" error={errors.area_id}>
        <SelectField
          id="c-area"
          name="area_id"
          options={areas}
          value={value.area_id}
          onValueChange={(v) => set("area_id", v)}
          invalid={!!errors.area_id}
          placeholder="Pilih area"
        />
      </Field>
      <Field id="c-plan" label="Paket" error={errors.plan_id}>
        <SelectField
          id="c-plan"
          name="plan_id"
          options={plans}
          value={value.plan_id}
          onValueChange={(v) => set("plan_id", v)}
          invalid={!!errors.plan_id}
          placeholder="Pilih paket"
        />
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Kepemilikan modem</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { v: "sewa", label: "Sewa", desc: "Modem milik GMU" },
              { v: "beli", label: "Beli", desc: "Modem milik pelanggan" },
            ] as const
          ).map((o) => (
            <label
              key={o.v}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-2xl border-2 px-4 py-3 has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
                value.ownership_type === o.v ? "border-primary bg-tint" : "border-border bg-card"
              )}
            >
              <input
                type="radio"
                name="ownership_type"
                value={o.v}
                checked={value.ownership_type === o.v}
                onChange={() => set("ownership_type", o.v)}
                className="sr-only"
              />
              <span className="font-medium text-ink">{o.label}</span>
              <span className="text-[13px] text-muted-foreground">{o.desc}</span>
            </label>
          ))}
        </div>
        {errors.ownership_type ? <p className="text-[13px] text-destructive">{errors.ownership_type}</p> : null}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] font-medium text-muted-foreground">Cara penjualan</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { v: "act", label: "Langsung", desc: "Dijual sendiri" },
              { v: "agen", label: "Lewat agen", desc: "Lewat agen/mitra" },
            ] as const
          ).map((o) => (
            <label
              key={o.v}
              className={cn(
                "flex cursor-pointer flex-col gap-0.5 rounded-2xl border-2 px-4 py-3 has-focus-visible:ring-2 has-focus-visible:ring-primary/30",
                value.sale_channel === o.v ? "border-primary bg-tint" : "border-border bg-card"
              )}
            >
              <input
                type="radio"
                name="sale_channel"
                value={o.v}
                checked={value.sale_channel === o.v}
                onChange={() => set("sale_channel", o.v)}
                className="sr-only"
              />
              <span className="font-medium text-ink">{o.label}</span>
              <span className="text-[13px] text-muted-foreground">{o.desc}</span>
            </label>
          ))}
        </div>
        {errors.sale_channel ? <p className="text-[13px] text-destructive">{errors.sale_channel}</p> : null}
      </fieldset>
      {value.sale_channel === "agen" ? (
        <Field id="c-agent" label="Nama agen (opsional)" error={errors.agent_name}>
          <Input
            id="c-agent"
            value={value.agent_name}
            maxLength={100}
            onChange={(e) => set("agent_name", e.target.value)}
            autoComplete="off"
            autoCapitalize="words"
            aria-invalid={!!errors.agent_name}
          />
        </Field>
      ) : null}
    </div>
  )
}
