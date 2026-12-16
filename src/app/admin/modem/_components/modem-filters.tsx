import Form from "next/form"
import Link from "next/link"
import { Search, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectField, type Option } from "@/components/form/select-field"
import { SortInputs } from "@/components/table/sort-head"
import type { SortState } from "@/lib/sort"

export type ModemFilterValues = {
  q: string
  status: string
  holder: string
  batch: string
}

// Filter lewat query string (GET), jadi bisa dibagikan dan tombol Kembali tetap jalan
export function ModemFilters({
  values,
  statuses,
  holders,
  batches,
  sort,
  defaultSort,
}: {
  values: ModemFilterValues
  sort: SortState
  defaultSort: SortState
  statuses: Option[]
  holders: Option[]
  batches: Option[]
}) {
  const active = values.q || values.status || values.holder || values.batch
  // key memaksa select reset saat filter dihapus lewat link
  const key = `${values.status}|${values.holder}|${values.batch}|${values.q}`
  return (
    <Form
      key={key}
      action="/admin/modem"
      className="grid gap-3 rounded-3xl border border-border bg-card p-5 md:grid-cols-2 md:p-6 xl:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))_auto]"
    >
      <SortInputs sort={sort} fallback={defaultSort} />
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-q" className="text-[13px] font-medium text-muted-foreground">
          Cari SN atau IMEI
        </Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="f-q"
            name="q"
            type="search"
            defaultValue={values.q}
            placeholder="Sebagian SN atau IMEI"
            autoComplete="off"
            className="pl-10 font-mono"
          />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-status" className="text-[13px] font-medium text-muted-foreground">
          Status
        </Label>
        <SelectField id="f-status" name="status" options={statuses} defaultValue={values.status || ""} placeholder="Semua status" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-holder" className="text-[13px] font-medium text-muted-foreground">
          Pemegang
        </Label>
        <SelectField id="f-holder" name="holder" options={holders} defaultValue={values.holder || ""} placeholder="Semua pemegang" />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-batch" className="text-[13px] font-medium text-muted-foreground">
          Batch PO
        </Label>
        <SelectField id="f-batch" name="batch" options={batches} defaultValue={values.batch || ""} placeholder="Semua batch" />
      </div>
      <div className="flex items-end gap-2 md:col-span-2 xl:col-span-1">
        <Button type="submit" className="flex-1 xl:flex-none">
          <Search /> Terapkan
        </Button>
        {active ? (
          <Button variant="outline" render={<Link href="/admin/modem" />} nativeButton={false}>
            <X /> Hapus filter
          </Button>
        ) : null}
      </div>
    </Form>
  )
}
