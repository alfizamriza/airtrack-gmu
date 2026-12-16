"use client"

import * as React from "react"
import { cn } from "cn"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { SortButtonHead, useClientSort } from "@/components/table/client-sort"
import type { SortDir } from "@/lib/sort"

export type Column<T> = {
  key: string
  header: string
  cell: (row: T) => React.ReactNode
  className?: string
  // Tampil di kartu HP sebagai judul (primary) atau baris kecil (secondary)
  mobile?: "primary" | "secondary" | "hidden"
  // Diisi = kolom bisa diurutkan dengan klik judul
  sortValue?: (row: T) => unknown
  sortFirstDir?: SortDir
}

// Tabel di desktop, daftar kartu di HP (DESIGN.md 5. Tabel)
export function MasterList<T>({
  rows,
  columns,
  rowKey,
  actions,
  empty,
}: {
  rows: T[]
  columns: Column<T>[]
  rowKey: (row: T) => string | number
  actions: (row: T) => React.ReactNode
  empty: string
}) {
  const accessors = Object.fromEntries(
    columns.filter((c) => c.sortValue).map((c) => [c.key, c.sortValue!])
  ) as Record<string, (row: T) => unknown>
  const { sorted, sort, toggle } = useClientSort(rows, accessors)

  if (rows.length === 0) {
    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center text-muted-foreground">
        {empty}
      </div>
    )
  }

  return (
    <>
      <div className="hidden overflow-hidden rounded-3xl border border-border bg-card md:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((c) =>
                c.sortValue ? (
                  <SortButtonHead
                    key={c.key}
                    label={c.header}
                    sortKey={c.key}
                    sort={sort}
                    onSort={toggle}
                    firstDir={c.sortFirstDir}
                    className={c.className}
                    align={c.className?.includes("text-right") ? "right" : "left"}
                  />
                ) : (
                  <TableHead key={c.key} className={c.className}>
                    {c.header}
                  </TableHead>
                )
              )}
              <TableHead className="w-px">
                <span className="sr-only">Aksi</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((r) => (
              <TableRow key={rowKey(r)}>
                {columns.map((c) => (
                  <TableCell key={c.key} className={c.className}>
                    {c.cell(r)}
                  </TableCell>
                ))}
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">{actions(r)}</div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="flex flex-col gap-3 md:hidden">
        {sorted.map((r) => (
          <li
            key={rowKey(r)}
            className="flex items-start gap-3 rounded-3xl border border-border bg-card p-5"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {columns
                .filter((c) => c.mobile !== "hidden")
                .map((c) => (
                  <div
                    key={c.key}
                    className={cn(
                      c.mobile === "primary"
                        ? "font-medium text-ink"
                        : "text-[13px] text-muted-foreground"
                    )}
                  >
                    {c.mobile === "primary" ? null : (
                      <span className="mr-1">{c.header}:</span>
                    )}
                    {c.cell(r)}
                  </div>
                ))}
            </div>
            <div className="flex shrink-0 flex-col gap-1">{actions(r)}</div>
          </li>
        ))}
      </ul>
    </>
  )
}
