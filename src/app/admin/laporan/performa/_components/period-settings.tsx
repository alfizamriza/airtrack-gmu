"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Loader2, Settings2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Field, FormMessage } from "@/components/form/field"
import { periodLabel } from "@/lib/performance"
import { TARGET_MAX } from "@/lib/validations/performance"
import { savePeriodSettings } from "../actions"

export type SettingsSales = { sales_id: string; name: string; area_name: string; target: number | null }

function toInt(v: string): number | null {
  const t = v.trim()
  return t === "" ? null : Number(t)
}

export function PeriodSettings({
  period,
  workingDays,
  defaultWorkingDays,
  sales,
}: {
  period: string
  // null = belum diatur (pakai Senin–Jumat)
  workingDays: number | null
  defaultWorkingDays: number
  sales: SettingsSales[]
}) {
  const router = useRouter()
  const [open, setOpen] = React.useState(false)
  const [wd, setWd] = React.useState(workingDays === null ? "" : String(workingDays))
  const [bulk, setBulk] = React.useState("")
  const [targets, setTargets] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(sales.map((s) => [s.sales_id, s.target === null ? "" : String(s.target)]))
  )
  const [error, setError] = React.useState<string>()
  const [message, setMessage] = React.useState<string>()
  const [pending, startTransition] = React.useTransition()

  // Isi ulang dari data server setiap kali dialog dibuka
  function onOpenChange(o: boolean) {
    if (pending) return
    if (o) {
      setWd(workingDays === null ? "" : String(workingDays))
      setTargets(Object.fromEntries(sales.map((s) => [s.sales_id, s.target === null ? "" : String(s.target)])))
      setBulk("")
      setError(undefined)
      setMessage(undefined)
    }
    setOpen(o)
  }

  function applyBulk() {
    const n = toInt(bulk)
    if (n === null || !Number.isInteger(n) || n < 0 || n > TARGET_MAX) {
      setError(`Isi target per hari 0–${TARGET_MAX} untuk semua sales.`)
      return
    }
    setError(undefined)
    setTargets(Object.fromEntries(sales.map((s) => [s.sales_id, String(n)])))
  }

  function submit() {
    const workingDaysNum = toInt(wd)
    if (workingDaysNum !== null && (!Number.isInteger(workingDaysNum) || workingDaysNum < 1 || workingDaysNum > 31)) {
      setError("Hari kerja harus 1–31, atau kosongkan untuk Senin–Jumat.")
      return
    }
    const list = sales.map((s) => ({ sales_id: s.sales_id, target: toInt(targets[s.sales_id] ?? "") }))
    const bad = list.find(
      (t) => t.target !== null && (!Number.isInteger(t.target) || t.target < 0 || t.target > TARGET_MAX)
    )
    if (bad) {
      const name = sales.find((s) => s.sales_id === bad.sales_id)?.name
      setError(`Target per hari ${name} harus angka bulat 0–${TARGET_MAX}.`)
      document.getElementById(`t-${bad.sales_id}`)?.focus()
      return
    }
    setError(undefined)
    setMessage(undefined)
    startTransition(async () => {
      const r = await savePeriodSettings({ period, working_days: workingDaysNum, targets: list })
      if (r.ok) {
        toast.success(r.message)
        setOpen(false)
        router.refresh()
        return
      }
      setMessage(r.message)
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={<Button variant="outline" />}>
        <Settings2 /> Atur periode
      </DialogTrigger>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Pengaturan {periodLabel(period)}</DialogTitle>
          <DialogDescription>
            Target per hari = jumlah ACT + AGEN yang harus dicapai sales setiap hari. Kosong = 1, isi 0 untuk sales yang
            tidak ditarget. Target (hari) = hari kerja sebulan untuk setiap sales yang punya target.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1">
          <Field
            id="s-wd"
            label="Hari kerja sebulan"
            hint={`Kosongkan untuk Senin–Jumat (${defaultWorkingDays} hari).`}
          >
            <Input
              id="s-wd"
              inputMode="numeric"
              value={wd}
              placeholder={String(defaultWorkingDays)}
              onChange={(e) => setWd(e.target.value.replace(/\D/g, "").slice(0, 2))}
              className="w-32 tabular-nums"
              disabled={pending}
            />
          </Field>

          <div className="flex flex-col gap-2 rounded-2xl bg-tint p-4">
            <label htmlFor="s-bulk" className="text-[13px] font-medium text-muted-foreground">
              Isi target per hari untuk semua sales
            </label>
            <div className="flex gap-2">
              <Input
                id="s-bulk"
                inputMode="numeric"
                value={bulk}
                placeholder="Contoh: 1"
                onChange={(e) => setBulk(e.target.value.replace(/\D/g, "").slice(0, 3))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    applyBulk()
                  }
                }}
                className="w-32 bg-card tabular-nums"
                disabled={pending}
              />
              <Button variant="outline" onClick={applyBulk} disabled={pending}>
                Terapkan ke semua
              </Button>
            </div>
            <p className="text-[13px] text-muted-foreground">Setelah itu ubah satu per satu di bawah bila perlu.</p>
          </div>

          {sales.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada akun sales aktif.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border">
              {sales.map((s) => (
                <li key={s.sales_id} className="flex items-center gap-3 px-4 py-2">
                  <label htmlFor={`t-${s.sales_id}`} className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium text-ink">{s.name}</span>
                    <span className="truncate text-[13px] text-muted-foreground">{s.area_name}</span>
                  </label>
                  <Input
                    id={`t-${s.sales_id}`}
                    inputMode="numeric"
                    value={targets[s.sales_id] ?? ""}
                    placeholder="1"
                    onChange={(e) =>
                      setTargets((t) => ({ ...t, [s.sales_id]: e.target.value.replace(/\D/g, "").slice(0, 3) }))
                    }
                    className="w-24 text-right tabular-nums"
                    aria-label={`Target per hari ${s.name}`}
                    disabled={pending}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {error ? <p className="text-[13px] text-destructive">{error}</p> : null}
        <FormMessage message={message} />
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
            Batal
          </Button>
          <Button disabled={pending} onClick={submit}>
            {pending ? <Loader2 className="animate-spin" /> : null}
            Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
