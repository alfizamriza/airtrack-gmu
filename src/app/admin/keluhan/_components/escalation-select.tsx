"use client"

import * as React from "react"
import { Copy, X } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { copyText } from "@/components/copy-button"
import { formatNumber } from "@/lib/format"
import { escalationList, type EscalationData } from "@/lib/escalation"

type Ctx = {
  ids: number[]
  selected: Set<number>
  toggle: (id: number) => void
  setAll: (on: boolean) => void
  clear: () => void
  data: Record<number, EscalationData>
}

const SelectionContext = React.createContext<Ctx | null>(null)

function useSelection() {
  const ctx = React.useContext(SelectionContext)
  if (!ctx) throw new Error("EscalationProvider tidak ditemukan")
  return ctx
}

// Pilihan tiket untuk "Salin eskalasi". Urutan salin = urutan di tabel.
// Pemanggil memberi key = daftar id, jadi pilihan kosong lagi saat halaman/filter berganti.
export function EscalationProvider({
  ids,
  data,
  children,
}: {
  ids: number[]
  data: Record<number, EscalationData>
  children: React.ReactNode
}) {
  const [selected, setSelected] = React.useState<Set<number>>(new Set())

  const value = React.useMemo<Ctx>(
    () => ({
      ids,
      selected,
      data,
      toggle: (id) =>
        setSelected((cur) => {
          const next = new Set(cur)
          if (next.has(id)) next.delete(id)
          else next.add(id)
          return next
        }),
      setAll: (on) => setSelected(on ? new Set(ids) : new Set()),
      clear: () => setSelected(new Set()),
    }),
    [ids, selected, data]
  )
  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>
}

export function RowCheck({ id, label }: { id: number; label: string }) {
  const { selected, toggle } = useSelection()
  return (
    <input
      type="checkbox"
      checked={selected.has(id)}
      onChange={() => toggle(id)}
      aria-label={`Pilih ${label}`}
      className="relative z-10 size-5 cursor-pointer accent-primary"
    />
  )
}

export function SelectAllCheck() {
  const { ids, selected, setAll } = useSelection()
  const all = ids.length > 0 && ids.every((id) => selected.has(id))
  const some = !all && ids.some((id) => selected.has(id))
  const ref = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = some
  }, [some])
  return (
    <input
      ref={ref}
      type="checkbox"
      checked={all}
      onChange={() => setAll(!all)}
      aria-label="Pilih semua tiket di halaman ini"
      className="size-5 cursor-pointer accent-primary"
    />
  )
}

export function EscalationToolbar() {
  const { ids, selected, clear, data } = useSelection()
  const count = selected.size

  async function copy() {
    const items = ids.filter((id) => selected.has(id)).map((id) => data[id])
    if (items.length === 0) return
    const ok = await copyText(escalationList(items))
    if (ok) toast.success(`${formatNumber(items.length)} keluhan disalin. Tempel di grup WhatsApp MyRepublic.`)
    else toast.error("Teks gagal disalin. Coba dari halaman detail keluhan.")
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl border border-border bg-card px-5 py-3">
      <span className="text-sm text-muted-foreground" aria-live="polite">
        {count === 0
          ? "Centang keluhan untuk disalin sebagai daftar eskalasi."
          : `${formatNumber(count)} keluhan dipilih`}
      </span>
      <div className="flex flex-wrap gap-2">
        {count > 0 ? (
          <Button variant="ghost" onClick={clear}>
            <X /> Hapus pilihan
          </Button>
        ) : null}
        <Button onClick={copy} disabled={count === 0}>
          <Copy /> Salin eskalasi
        </Button>
      </div>
    </div>
  )
}
