"use client"

import * as React from "react"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { cn } from "cn"
import { TableHead } from "@/components/ui/table"
import { compareValues, nextSort, type SortDir, type SortState } from "@/lib/sort"

// Urut di browser untuk tabel yang datanya sudah lengkap (master, sales, laporan).
// accessors: nilai yang dibandingkan per kolom. null = urutan asli.
export function useClientSort<T, K extends string>(
  rows: T[],
  accessors: Record<K, (row: T) => unknown>,
  initial: SortState<K> | null = null
) {
  const [sort, setSort] = React.useState<SortState<K> | null>(initial)
  const sorted = React.useMemo(() => {
    if (!sort) return rows
    const get = accessors[sort.key]
    // Urutan stabil: baris dengan nilai sama tetap di urutan asli
    return rows
      .map((row, i) => ({ row, i }))
      .sort((a, b) => compareValues(get(a.row), get(b.row), sort.dir) || a.i - b.i)
      .map((x) => x.row)
    // accessors dibuat ulang tiap render; cukup ikuti data dan urutan
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort])
  const toggle = React.useCallback(
    (key: K, firstDir: SortDir = "asc") =>
      setSort((cur) => (cur ? nextSort(cur, key, firstDir) : { key, dir: firstDir })),
    []
  )
  return { sorted, sort, toggle }
}

export function SortButtonHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  firstDir = "asc",
  className,
  align = "left",
}: {
  label: React.ReactNode
  sortKey: K
  sort: SortState<K> | null
  onSort: (key: K, firstDir: SortDir) => void
  firstDir?: SortDir
  className?: string
  align?: "left" | "right"
}) {
  const active = sort?.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
  return (
    <TableHead aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={className}>
      <button
        type="button"
        onClick={() => onSort(sortKey, firstDir)}
        className={cn(
          "-mx-1 inline-flex items-center gap-1 rounded-md px-1 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30",
          align === "right" && "flex-row-reverse",
          active && "text-ink"
        )}
      >
        {label}
        <Icon className={cn("size-3.5 shrink-0", !active && "opacity-40")} aria-hidden="true" />
      </button>
    </TableHead>
  )
}
