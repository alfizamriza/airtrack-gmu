"use client"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type Option = { value: string; label: string }

// Select Base UI yang ikut terkirim di FormData lewat `name`.
// Tanpa `value` = tidak terkontrol (pakai defaultValue); dengan `value` = terkontrol.
export function SelectField({
  id,
  name,
  options,
  defaultValue,
  value,
  onValueChange,
  placeholder = "Pilih…",
  invalid,
  disabled,
}: {
  id: string
  name: string
  options: Option[]
  defaultValue?: string | null
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  invalid?: boolean
  disabled?: boolean
}) {
  const controlled = value !== undefined
  return (
    <Select
      name={name}
      items={options}
      disabled={disabled}
      {...(controlled
        ? { value: value || null, onValueChange: (v: string | null) => onValueChange?.(v ?? "") }
        : { defaultValue: defaultValue ?? null })}
    >
      <SelectTrigger id={id} aria-invalid={invalid} className="w-full">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
