import Form from "next/form"
import Link from "next/link"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectField, type Option } from "@/components/form/select-field"
import { SortInputs } from "@/components/table/sort-head"
import type { SortState } from "@/lib/sort"

export type TicketFilterValues = {
  q: string
  status: string
  kategori: string
  area: string
  sales: string
  lama: string
}

// F-46: filter status, kategori, area, sales, dan lama terbuka (GET)
export function TicketFilters({
  values,
  sort,
  defaultSort,
  statuses,
  categories,
  areas,
  sales,
  overdueDays,
}: {
  values: TicketFilterValues
  sort: SortState
  defaultSort: SortState
  statuses: Option[]
  categories: Option[]
  areas: Option[]
  sales: Option[]
  overdueDays: number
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
      action="/admin/keluhan"
      className="grid gap-3 rounded-3xl border border-border bg-card p-5 md:grid-cols-3 md:p-6 xl:grid-cols-[minmax(0,1.3fr)_repeat(5,minmax(0,1fr))_auto]"
    >
      <SortInputs sort={sort} fallback={defaultSort} />
      {field(
        "k-q",
        "Cari nama pelanggan",
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="k-q" name="q" type="search" defaultValue={values.q} autoComplete="off" className="pl-10" />
        </div>
      )}
      {field(
        "k-status",
        "Status",
        <SelectField
          id="k-status"
          name="status"
          options={statuses}
          defaultValue={values.status}
          placeholder="Terbuka"
        />
      )}
      {field(
        "k-kategori",
        "Jenis",
        <SelectField
          id="k-kategori"
          name="kategori"
          options={categories}
          defaultValue={values.kategori}
          placeholder="Semua jenis"
        />
      )}
      {field(
        "k-area",
        "Area",
        <SelectField id="k-area" name="area" options={areas} defaultValue={values.area} placeholder="Semua area" />
      )}
      {field(
        "k-sales",
        "Sales",
        <SelectField id="k-sales" name="sales" options={sales} defaultValue={values.sales} placeholder="Semua sales" />
      )}
      {field(
        "k-lama",
        "Lama terbuka",
        <SelectField
          id="k-lama"
          name="lama"
          options={[
            { value: "", label: "Semua" },
            { value: "terlambat", label: `Lebih dari ${overdueDays} hari` },
          ]}
          defaultValue={values.lama}
          placeholder="Semua"
        />
      )}
      <div className="flex items-end gap-2 md:col-span-3 xl:col-span-1">
        <Button type="submit" className="flex-1 xl:flex-none">
          <Search /> Terapkan
        </Button>
        {active ? (
          <Button variant="outline" render={<Link href="/admin/keluhan" />} nativeButton={false}>
            <X /> Hapus filter
          </Button>
        ) : null}
      </div>
    </Form>
  )
}
