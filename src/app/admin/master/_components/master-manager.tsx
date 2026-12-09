"use client"

import * as React from "react"
import { Loader2, Pencil, Plus, Power, PowerOff } from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Field } from "@/components/form/field"
import { SelectField } from "@/components/form/select-field"
import { formToObject, useServerForm } from "@/hooks/use-server-form"
import { formatRupiah } from "@/lib/format"
import {
  NUMERIC_SETTINGS,
  WAREHOUSE_AREA_KEY,
  WA_TEMPLATE_MAX,
  areaSchema,
  isTextSetting,
  asmSchema,
  materialSchema,
  planSchema,
  settingSchema,
} from "@/lib/validations/master"
import type { Tables } from "@/types/database"
import { saveArea, saveAsm, saveMaterial, savePlan, saveSetting, setPlanActive } from "../actions"
import { EntityDialog, type FieldConfig } from "./entity-dialog"
import { MasterList, type Column } from "./master-list"

type Area = Pick<Tables<"areas">, "id" | "name">
type Asm = Pick<Tables<"asms">, "id" | "asm_code" | "asm_name" | "bsm_code" | "bsm_name">
type Material = Pick<Tables<"materials">, "id" | "material_code" | "name">
type Plan = Pick<Tables<"plans">, "id" | "name" | "price_before_tax" | "is_active">
type Setting = Tables<"app_settings">

export type MasterData = {
  areas: Area[]
  asms: Asm[]
  materials: Material[]
  plans: Plan[]
  settings: Setting[]
}

const TABS = [
  { value: "area", label: "Area" },
  { value: "asm", label: "ASM/BSM" },
  { value: "material", label: "Material" },
  { value: "paket", label: "Paket" },
  { value: "pengaturan", label: "Pengaturan" },
] as const

type TabValue = (typeof TABS)[number]["value"]

const AREA_FIELDS: FieldConfig[] = [{ name: "name", label: "Nama area", placeholder: "Kabupaten Bireuen" }]
const ASM_FIELDS: FieldConfig[] = [
  { name: "asm_code", label: "Kode ASM", placeholder: "7000123", mono: true, inputMode: "numeric", half: true },
  { name: "asm_name", label: "Nama ASM", placeholder: "KOTA BANDA ACEH - KHALIDI HD", half: true },
  {
    name: "bsm_code",
    label: "Kode BSM (opsional)",
    placeholder: "7000122",
    mono: true,
    inputMode: "numeric",
    half: true,
  },
  { name: "bsm_name", label: "Nama BSM (opsional)", placeholder: "PT GLOBAL MANDIRI USK", half: true },
]
const MATERIAL_FIELDS: FieldConfig[] = [
  { name: "material_code", label: "Kode material", placeholder: "100002650", mono: true, inputMode: "numeric" },
  { name: "name", label: "Nama material", placeholder: "CPE ZTE MC8501 (FWA)" },
]
const PLAN_FIELDS: FieldConfig[] = [
  { name: "name", label: "Nama paket", placeholder: "Rent Air100 Hemat" },
  {
    name: "price_before_tax",
    label: "Harga sebelum pajak (opsional)",
    hint: "Angka rupiah tanpa titik, contoh 115000.",
    placeholder: "115000",
    inputMode: "numeric",
    mono: true,
  },
]

type DialogState =
  | { kind: "area"; row?: Area }
  | { kind: "asm"; row?: Asm }
  | { kind: "material"; row?: Material }
  | { kind: "plan"; row?: Plan }
  | null

function EditButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClick} aria-label={label}>
      <Pencil /> Ubah
    </Button>
  )
}

function TabHeader({ text, addLabel, onAdd }: { text: string; addLabel?: string; onAdd?: () => void }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground">{text}</p>
      {onAdd ? (
        <Button onClick={onAdd} className="w-full sm:w-auto">
          <Plus /> {addLabel}
        </Button>
      ) : null}
    </div>
  )
}

function PlanToggle({ plan }: { plan: Plan }) {
  const [pending, startTransition] = React.useTransition()
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const r = await setPlanActive({ id: plan.id, is_active: !plan.is_active })
          if (r.ok) toast.success(r.message)
          else toast.error(r.message ?? "Status paket gagal diubah.")
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" /> : plan.is_active ? <PowerOff /> : <Power />}
      {plan.is_active ? "Nonaktifkan" : "Aktifkan"}
    </Button>
  )
}

function SettingRow({ setting, areas }: { setting: Setting; areas: Area[] }) {
  const { submit, errors, pending } = useServerForm(settingSchema, saveSetting)
  const rule = NUMERIC_SETTINGS[setting.key]
  const isText = isTextSetting(setting.key)
  const id = `set-${setting.key}`
  const error = errors?.value?.[0]
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit({ ...formToObject(e.currentTarget), key: setting.key })
      }}
      className={cn(
        "flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 md:p-6",
        !isText && "md:flex-row md:items-end"
      )}
    >
      <div className="flex flex-1 flex-col gap-1">
        <span className="font-medium text-ink">{setting.description ?? setting.key}</span>
        <span className="font-mono text-[13px] text-muted-foreground">{setting.key}</span>
      </div>
      {isText ? (
        <Field
          id={id}
          label="Teks pesan"
          hint="{nama} = nama pelanggan, {paket} = nama paket, {sales} = nama sales."
          error={error}
        >
          <Textarea
            id={id}
            name="value"
            defaultValue={setting.value}
            rows={4}
            maxLength={WA_TEMPLATE_MAX}
            aria-invalid={!!error}
          />
        </Field>
      ) : setting.key === WAREHOUSE_AREA_KEY ? (
        <Field id={id} label="Area gudang" error={error} className="md:w-64">
          <SelectField
            id={id}
            name="value"
            options={areas.map((a) => ({ value: String(a.id), label: a.name }))}
            defaultValue={setting.value}
            placeholder="Pilih area"
          />
        </Field>
      ) : (
        <Field id={id} label={rule ? `Nilai (${rule.unit})` : "Nilai"} error={error} className="md:w-48">
          <Input
            id={id}
            name="value"
            defaultValue={setting.value}
            inputMode={rule ? "numeric" : undefined}
            className="tabular-nums"
            aria-invalid={!!error}
          />
        </Field>
      )}
      <Button type="submit" variant="outline" disabled={pending} className={cn("md:mb-0", isText && "md:self-end")}>
        {pending ? <Loader2 className="animate-spin" /> : null}
        Simpan
      </Button>
    </form>
  )
}

export function MasterManager({ data }: { data: MasterData }) {
  const [tab, setTab] = React.useState<TabValue>("area")
  const [dialog, setDialog] = React.useState<DialogState>(null)
  const close = React.useCallback(() => setDialog(null), [])

  const areaColumns: Column<Area>[] = [{ key: "name", header: "Nama area", cell: (r) => r.name, mobile: "primary" }]
  const asmColumns: Column<Asm>[] = [
    { key: "asm_name", header: "Nama ASM", cell: (r) => r.asm_name, mobile: "primary" },
    {
      key: "asm_code",
      header: "Kode ASM",
      cell: (r) => <span className="font-mono tabular-nums">{r.asm_code}</span>,
    },
    {
      key: "bsm",
      header: "BSM",
      cell: (r) =>
        r.bsm_code || r.bsm_name ? (
          <>
            {r.bsm_code ? <span className="font-mono tabular-nums">{r.bsm_code}</span> : null}
            {r.bsm_code && r.bsm_name ? " · " : null}
            {r.bsm_name}
          </>
        ) : (
          "-"
        ),
    },
  ]
  const materialColumns: Column<Material>[] = [
    { key: "name", header: "Nama material", cell: (r) => r.name, mobile: "primary" },
    {
      key: "material_code",
      header: "Kode material",
      cell: (r) => <span className="font-mono tabular-nums">{r.material_code}</span>,
    },
  ]
  const planColumns: Column<Plan>[] = [
    { key: "name", header: "Nama paket", cell: (r) => r.name, mobile: "primary" },
    {
      key: "price",
      header: "Harga sebelum pajak",
      cell: (r) => <span className="tabular-nums">{formatRupiah(r.price_before_tax)}</span>,
      className: "text-right",
    },
    {
      key: "status",
      header: "Status",
      cell: (r) => (r.is_active ? <Badge variant="success">Aktif</Badge> : <Badge variant="neutral">Nonaktif</Badge>),
    },
  ]

  return (
    <>
      <Tabs value={tab} onValueChange={(v) => setTab(v as TabValue)} className="gap-4 md:gap-6">
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <TabsList>
            {TABS.map((t) => (
              <TabsTrigger key={t.value} value={t.value}>
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>

        <TabsContent value="area" className="flex flex-col gap-4">
          <TabHeader
            text="Kabupaten/kota tempat sales bertugas."
            addLabel="Tambah area"
            onAdd={() => setDialog({ kind: "area" })}
          />
          <MasterList
            rows={data.areas}
            columns={areaColumns}
            rowKey={(r) => r.id}
            empty="Belum ada area."
            actions={(r) => <EditButton label={`Ubah ${r.name}`} onClick={() => setDialog({ kind: "area", row: r })} />}
          />
        </TabsContent>

        <TabsContent value="asm" className="flex flex-col gap-4">
          <TabHeader
            text="Atasan sales sesuai laporan MyRepublic (ASM dan BSM)."
            addLabel="Tambah ASM"
            onAdd={() => setDialog({ kind: "asm" })}
          />
          <MasterList
            rows={data.asms}
            columns={asmColumns}
            rowKey={(r) => r.id}
            empty="Belum ada ASM."
            actions={(r) => (
              <EditButton label={`Ubah ${r.asm_name}`} onClick={() => setDialog({ kind: "asm", row: r })} />
            )}
          />
        </TabsContent>

        <TabsContent value="material" className="flex flex-col gap-4">
          <TabHeader
            text="Jenis perangkat modem yang diterima dari PO."
            addLabel="Tambah material"
            onAdd={() => setDialog({ kind: "material" })}
          />
          <MasterList
            rows={data.materials}
            columns={materialColumns}
            rowKey={(r) => r.id}
            empty="Belum ada material."
            actions={(r) => (
              <EditButton label={`Ubah ${r.name}`} onClick={() => setDialog({ kind: "material", row: r })} />
            )}
          />
        </TabsContent>

        <TabsContent value="paket" className="flex flex-col gap-4">
          <TabHeader
            text="Paket yang bisa dipilih sales saat input penjualan. Paket nonaktif tidak muncul di form."
            addLabel="Tambah paket"
            onAdd={() => setDialog({ kind: "plan" })}
          />
          <MasterList
            rows={data.plans}
            columns={planColumns}
            rowKey={(r) => r.id}
            empty="Belum ada paket."
            actions={(r) => (
              <>
                <EditButton label={`Ubah ${r.name}`} onClick={() => setDialog({ kind: "plan", row: r })} />
                <PlanToggle plan={r} />
              </>
            )}
          />
        </TabsContent>

        <TabsContent value="pengaturan" className="flex flex-col gap-4">
          <TabHeader text="Batas waktu pemeriksaan otomatis dan template pesan WhatsApp untuk follow-up." />
          {data.settings.length === 0 ? (
            <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
              Belum ada pengaturan.
            </div>
          ) : (
            data.settings.map((s) => <SettingRow key={s.key} setting={s} areas={data.areas} />)
          )}
        </TabsContent>
      </Tabs>

      {dialog?.kind === "area" ? (
        <EntityDialog
          title={dialog.row ? "Ubah area" : "Tambah area"}
          fields={AREA_FIELDS}
          schema={areaSchema}
          action={saveArea}
          id={dialog.row?.id}
          initial={dialog.row ? { name: dialog.row.name } : undefined}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "asm" ? (
        <EntityDialog
          title={dialog.row ? "Ubah ASM" : "Tambah ASM"}
          fields={ASM_FIELDS}
          schema={asmSchema}
          action={saveAsm}
          id={dialog.row?.id}
          initial={
            dialog.row
              ? {
                  asm_code: dialog.row.asm_code,
                  asm_name: dialog.row.asm_name,
                  bsm_code: dialog.row.bsm_code ?? "",
                  bsm_name: dialog.row.bsm_name ?? "",
                }
              : undefined
          }
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "material" ? (
        <EntityDialog
          title={dialog.row ? "Ubah material" : "Tambah material"}
          description={dialog.row ? "Perubahan berlaku untuk semua modem dengan material ini." : undefined}
          fields={MATERIAL_FIELDS}
          schema={materialSchema}
          action={saveMaterial}
          id={dialog.row?.id}
          initial={dialog.row ? { material_code: dialog.row.material_code, name: dialog.row.name } : undefined}
          onClose={close}
        />
      ) : null}
      {dialog?.kind === "plan" ? (
        <EntityDialog
          title={dialog.row ? "Ubah paket" : "Tambah paket"}
          fields={PLAN_FIELDS}
          schema={planSchema}
          action={savePlan}
          id={dialog.row?.id}
          initial={
            dialog.row
              ? {
                  name: dialog.row.name,
                  price_before_tax: dialog.row.price_before_tax?.toString() ?? "",
                }
              : undefined
          }
          onClose={close}
        />
      ) : null}
    </>
  )
}
