"use client"

import * as React from "react"
import Link from "next/link"
import { Search, Users } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  INCOMPLETE_LABEL,
  MATCH_STATUS_LABEL,
  MATCH_STATUS_VARIANT,
  OWNERSHIP_LABEL,
  type MatchStatus,
  type OwnershipType,
} from "@/lib/sale"

export type CustomerItem = {
  id: number
  name: string
  address: string
  sn: string
  plan: string | null
  ownership: OwnershipType
  installedAt: string // DD/MM/YYYY
  match: MatchStatus
  incomplete: boolean // pelanggan lama yang belum dilengkapi
}

// F-55: pelanggan yang dipasang sales ini (hanya baca)
export function CustomerList({ items }: { items: CustomerItem[] }) {
  const [q, setQ] = React.useState("")
  const needle = q.trim().toLowerCase()
  const shown = needle
    ? items.filter(
        (c) =>
          c.name.toLowerCase().includes(needle) ||
          c.sn.toLowerCase().includes(needle) ||
          c.address.toLowerCase().includes(needle)
      )
    : items

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-border bg-card p-8 text-center">
        <span className="flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
          <Users className="size-5" />
        </span>
        <p className="font-medium text-ink">Belum ada pelanggan</p>
        <p className="text-sm text-muted-foreground">
          Pelanggan muncul di sini setelah Anda menjual modem lewat menu Jual.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama, alamat, atau SN"
          aria-label="Cari nama, alamat, atau SN"
          className="pl-11"
        />
      </div>
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {needle ? `${shown.length} dari ${items.length} pelanggan` : `${items.length} pelanggan`}
      </p>
      {shown.length === 0 ? (
        <p className="rounded-3xl border border-border bg-card p-5 text-center text-muted-foreground">
          Tidak ada pelanggan yang cocok dengan “{q}”.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {shown.map((c) => (
            <li key={c.id}>
              <Link
                href={`/sales/pelanggan/${c.id}`}
                className="flex flex-col gap-2 rounded-3xl border border-border bg-card p-4 outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary/30"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 font-medium text-ink">{c.name}</span>
                  <Badge variant={MATCH_STATUS_VARIANT[c.match]} className="shrink-0">
                    {MATCH_STATUS_LABEL[c.match]}
                  </Badge>
                </div>
                {c.incomplete ? (
                  <Badge variant="warning" className="w-fit">
                    {INCOMPLETE_LABEL}
                  </Badge>
                ) : null}
                <p className="text-sm text-muted-foreground">{c.address}</p>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[13px]">
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">SN</dt>
                    <dd className="font-mono text-ink tabular-nums break-all">{c.sn}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-muted-foreground">Dipasang</dt>
                    <dd className="text-ink tabular-nums">{c.installedAt}</dd>
                  </div>
                  <div className="col-span-2 flex flex-col">
                    <dt className="text-muted-foreground">Paket</dt>
                    <dd className="text-ink">
                      {c.plan ?? "-"} · {OWNERSHIP_LABEL[c.ownership]}
                    </dd>
                  </div>
                </dl>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
