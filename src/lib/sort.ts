// Urutan tabel lewat query string: ?urut=<kolom>&arah=asc|desc
// Dipakai tabel yang datanya diambil per halaman di server (modem, pelanggan, keluhan, dst.).

export type SortDir = "asc" | "desc"
export type SortState<K extends string = string> = { key: K; dir: SortDir }

function one(v: string | string[] | undefined): string {
  return (Array.isArray(v) ? v[0] : v)?.trim() ?? ""
}

// Nama parameter; halaman dengan dua tabel memakai pasangan kedua (contoh urut2/arah2)
export type SortParamNames = { key: string; dir: string }
const DEFAULT_NAMES: SortParamNames = { key: "urut", dir: "arah" }

// Kolom di luar daftar diabaikan (nilai query string tidak dipercaya)
export function parseSort<K extends string>(
  sp: Record<string, string | string[] | undefined>,
  keys: readonly K[],
  fallback: SortState<K>,
  names: SortParamNames = DEFAULT_NAMES
): SortState<K> {
  const key = one(sp[names.key]) as K
  const dir = one(sp[names.dir])
  if (!keys.includes(key)) return fallback
  return { key, dir: dir === "asc" || dir === "desc" ? dir : fallback.dir }
}

// Tambahkan urut/arah ke URLSearchParams kalau berbeda dari bawaan
export function setSortParams(
  p: URLSearchParams,
  sort: SortState,
  fallback: SortState,
  names: SortParamNames = DEFAULT_NAMES
) {
  if (sort.key !== fallback.key || sort.dir !== fallback.dir) {
    p.set(names.key, sort.key)
    p.set(names.dir, sort.dir)
  }
}

// Klik kolom yang sama membalik arah; kolom lain mulai dari arah bawaannya
export function nextSort<K extends string>(current: SortState<K>, key: K, firstDir: SortDir): SortState<K> {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" }
  return { key, dir: firstDir }
}

// Pembanding untuk urut di browser: kosong selalu di bawah, teks memakai urutan bahasa Indonesia
export function compareValues(a: unknown, b: unknown, dir: SortDir): number {
  const emptyA = a === null || a === undefined || a === ""
  const emptyB = b === null || b === undefined || b === ""
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1
  const r =
    typeof a === "number" && typeof b === "number"
      ? a - b
      : typeof a === "boolean" && typeof b === "boolean"
        ? Number(a) - Number(b)
        : String(a).localeCompare(String(b), "id", { numeric: true, sensitivity: "base" })
  return dir === "asc" ? r : -r
}
