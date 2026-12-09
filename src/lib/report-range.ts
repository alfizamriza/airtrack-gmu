// Batas bulan dalam WIB untuk kolom timestamptz, dan pengambilan data bertahap.

// "2026-12-01" -> "2027-01-01"
export function nextPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number)
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`
}

// Rentang [from, to) dalam WIB untuk filter timestamptz (gte from, lt to)
export function periodBounds(period: string): { from: string; to: string } {
  return { from: `${period}T00:00:00+07:00`, to: `${nextPeriod(period)}T00:00:00+07:00` }
}

// Supabase membatasi satu respons PostgREST (bawaan 1000 baris). Ambil per halaman
// sampai habis, dengan batas atas supaya tidak berjalan tanpa akhir.
const PAGE = 1000

export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  max = 20000
): Promise<{ data: T[]; error: { message: string } | null; truncated: boolean }> {
  const out: T[] = []
  for (let from = 0; from < max; from += PAGE) {
    const { data, error } = await page(from, Math.min(from + PAGE, max) - 1)
    if (error) return { data: out, error, truncated: false }
    const rows = data ?? []
    out.push(...rows)
    if (rows.length < PAGE) return { data: out, error: null, truncated: false }
  }
  return { data: out, error: null, truncated: true }
}

// Membaca jam: di Server Component panggil hanya setelah createClient() / await io().
export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

// Umur dalam hari penuh sejak `iso` (membaca jam, aturan sama dengan daysAgoIso)
export function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / (24 * 60 * 60 * 1000)))
}
