import Form from "next/form"
import Link from "next/link"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectField, type Option } from "@/components/form/select-field"
import { SortInputs } from "@/components/table/sort-head"
import type { SortState } from "@/lib/sort"

export type CustomerFilterValues = { q: string; sales: string; area: string; asm: string; status: string }

// Filter lewat query string (GET): bisa dibagikan dan tombol Kembali tetap jalan
export function CustomerFilters({
  values,
  sort,
  defaultSort,
  sales,
  areas,
  asms,
  statuses,
}: {
  values: CustomerFilterValues
  sort: SortState
  defaultSort: SortState
  sales: Option[]
  areas: Option[]
  asms: Option[]
  statuses: Option[]
}) {
  const active = Object.values(values).some(Boolean)
  const key = Object.values(values).join("|")
  const field = (id: string, label: string, child: React.ReactNode) => (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-[13px] font-medium text-muted-foreground">
        {label}
      </Label>
      {child}
    </div>
  )
  return (
    <Form
      key={key}
      action="/admin/pelanggan"
      className="grid gap-3 rounded-3xl border border-border bg-card p-5 md:grid-cols-2 md:p-6 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))_auto]"
    >
      <SortInputs sort={sort} fallback={defaultSort} />
      {field(
        "f-q",
        "Cari nama, SN, atau FAB",
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="f-q" name="q" type="search" defaultValue={values.q} autoComplete="off" className="pl-10" />
        </div>
      )}
      {field(
        "f-sales",
        "Sales",
        <SelectField id="f-sales" name="sales" options={sales} defaultValue={values.sales} placeholder="Semua sales" />
      )}
      {field(
        "f-area",
        "Area",
        <SelectField id="f-area" name="area" options={areas} defaultValue={values.area} placeholder="Semua area" />
      )}
      {field(
        "f-asm",
        "ASM",
        <SelectField id="f-asm" name="asm" options={asms} defaultValue={values.asm} placeholder="Semua ASM" />
      )}
      {field(
        "f-status",
        "Status",
        <SelectField
          id="f-status"
          name="status"
          options={statuses}
          defaultValue={values.status}
          placeholder="Semua status"
        />
      )}
      <div className="flex items-end gap-2 md:col-span-2 xl:col-span-1">
        <Button type="submit" className="flex-1 xl:flex-none">
          <Search /> Terapkan
        </Button>
        {active ? (
          <Button variant="outline" render={<Link href="/admin/pelanggan" />} nativeButton={false}>
            <X /> Hapus filter
          </Button>
        ) : null}
      </div>
    </Form>
  )
}
