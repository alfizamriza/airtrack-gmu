const TZ = "Asia/Jakarta"

const dateFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
})

const timeFmt = new Intl.DateTimeFormat("id-ID", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

// DD/MM/YYYY. Kolom `date` Postgres ("2026-12-07") diformat apa adanya, tanpa geser zona.
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "-"
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-")
    return `${d}/${m}/${y}`
  }
  return dateFmt.format(new Date(value))
}

// DD/MM/YYYY HH.mm WIB
export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "-"
  const d = new Date(value)
  return `${dateFmt.format(d)} ${timeFmt.format(d)} WIB`
}

// Tanggal hari ini di WIB, format YYYY-MM-DD (untuk default input date).
// Membaca jam: di Server Component panggil hanya setelah `await io()`
// (atau setelah createClient(), yang sudah memanggil io()).
export function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date())
}

export function formatNumber(n: number | null | undefined): string {
  return new Intl.NumberFormat("id-ID").format(n ?? 0)
}

export function formatRupiah(n: number | null | undefined): string {
  if (n == null) return "-"
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n)
}
