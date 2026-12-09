// Sama dengan public.imei_valid() di database: 15 digit + cek Luhn
export function isValidImei(value: string): boolean {
  if (!/^\d{15}$/.test(value)) return false
  let sum = 0
  for (let i = 0; i < 15; i++) {
    let d = Number(value[i])
    if (i % 2 === 1) {
      d *= 2
      if (d > 9) d -= 9
    }
    sum += d
  }
  return sum % 10 === 0
}

// SN: huruf/angka/tanda hubung, 4–40 karakter (contoh 323961966677)
export const SN_PATTERN = /^[A-Za-z0-9-]{4,40}$/

export function normalizeCode(raw: string): string {
  return raw.trim().replace(/\s+/g, "")
}

// SN modem: tanpa spasi dan huruf besar di semua jalur (scan, ketik, impor Excel, laporan).
// Fungsi DB public.normalize_sn() melakukan hal yang sama.
export function normalizeSn(raw: string): string {
  return normalizeCode(raw).toUpperCase()
}
