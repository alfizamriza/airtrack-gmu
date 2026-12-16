import type * as React from "react"
import Link from "next/link"
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react"
import { cn } from "cn"
import { TableHead } from "@/components/ui/table"
import { nextSort, type SortDir, type SortParamNames, type SortState } from "@/lib/sort"

// Judul kolom yang bisa diklik untuk mengurutkan (server, lewat link ?urut=&arah=).
// Komponen server: tanpa hook, aman dipakai di halaman yang mengambil data per halaman.
export function SortHead<K extends string>({
  label,
  sortKey,
  sort,
  href,
  firstDir = "asc",
  className,
  align = "left",
  extra,
  sub,
}: {
  label: string
  // Di samping judul, di luar link (contoh: tombol InfoHint)
  extra?: React.ReactNode
  // Baris kecil di bawah judul (contoh: "keadaan saat ini")
  sub?: React.ReactNode
  sortKey: K
  sort: SortState<K>
  href: (next: SortState<K>) => string
  // Arah pertama saat kolom diklik: tanggal dan angka biasanya "desc" (terbaru/terbesar dulu)
  firstDir?: SortDir
  className?: string
  align?: "left" | "right"
}) {
  const active = sort.key === sortKey
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown
  return (
    <TableHead aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={className}>
      <span className={cn("inline-flex flex-col leading-tight", align === "right" ? "items-end" : "items-start")}>
        <span className="inline-flex items-center gap-1">
          <Link
            href={href(nextSort(sort, sortKey, firstDir))}
            scroll={false}
            className={cn(
              "-mx-1 inline-flex items-center gap-1 rounded-md px-1 outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-primary/30",
              align === "right" && "flex-row-reverse",
              active && "text-ink"
            )}
          >
            {label}
            <Icon className={cn("size-3.5 shrink-0", !active && "opacity-40")} aria-hidden="true" />
          </Link>
          {extra}
        </span>
        {sub ? <span className="text-[11px] font-normal text-muted-foreground">{sub}</span> : null}
      </span>
    </TableHead>
  )
}

// Hidden input supaya urutan tetap saat form filter dikirim
export function SortInputs({
  sort,
  fallback,
  names = { key: "urut", dir: "arah" },
}: {
  sort: SortState
  fallback: SortState
  names?: SortParamNames
}) {
  if (sort.key === fallback.key && sort.dir === fallback.dir) return null
  return (
    <>
      <input type="hidden" name={names.key} value={sort.key} />
      <input type="hidden" name={names.dir} value={sort.dir} />
    </>
  )
}
