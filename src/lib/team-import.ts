// Impor akun sales dari sheet "04 MASTER TIM" (kolom Nama Tim, Area).
// Dipakai di client (pratinjau) dan server (pembuatan akun), jadi tanpa import server.

export const TEAM_SHEET_NAME = "04 MASTER TIM"
export const TEAM_IMPORT_MAX = 100
export const EMAIL_DOMAIN = "gmu.local"

export type TeamSheetRow = { name: string; area: string }

const norm = (v: unknown) =>
  String(v ?? "")
    .replace(/\s+/g, " ")
    .trim()

export const nameKey = (v: string) => norm(v).toLowerCase()

// Sheet "04 MASTER TIM"; cadangan: sheet lain yang namanya memuat "MASTER TIM"
export function findTeamSheet(names: string[]): string | null {
  const exact = names.find((n) => nameKey(n) === nameKey(TEAM_SHEET_NAME))
  return exact ?? names.find((n) => nameKey(n).includes("master tim")) ?? null
}

// Baris judul dicari di 15 baris pertama: sel "Nama Tim" dan "Area"
export function parseTeamSheet(raw: unknown[][]): { rows: TeamSheetRow[]; error?: string } {
  for (let h = 0; h < Math.min(raw.length, 15); h++) {
    const header = (raw[h] ?? []).map((c) => nameKey(String(c ?? "")))
    const nameCol = header.indexOf("nama tim")
    const areaCol = header.indexOf("area")
    if (nameCol < 0 || areaCol < 0) continue
    const rows: TeamSheetRow[] = []
    for (const r of raw.slice(h + 1)) {
      const name = norm(r?.[nameCol])
      if (!name) continue
      rows.push({ name, area: norm(r?.[areaCol]) })
    }
    return { rows }
  }
  return { rows: [], error: 'Kolom "Nama Tim" dan "Area" tidak ditemukan di sheet.' }
}

// "Muhammad Rizki, S.E." -> "muhammadrizkise"
export function emailLocalPart(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 40)
}

// Dengan kode sales: <kode>@gmu.local (sama dengan Tambah sales). Tanpa kode: <nama-tanpa-spasi>@gmu.local
export function teamEmail(name: string, code: string): string {
  const local = code.trim() || emailLocalPart(name) || "sales"
  return `${local}@${EMAIL_DOMAIN}`
}

// Email yang sudah dipakai mendapat akhiran angka: budi@ -> budi2@
export function uniqueEmail(email: string, taken: Set<string>): string {
  if (!taken.has(email)) return email
  const [local, domain] = email.split("@")
  for (let i = 2; ; i++) {
    const next = `${local}${i}@${domain}`
    if (!taken.has(next)) return next
  }
}
