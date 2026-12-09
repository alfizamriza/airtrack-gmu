export const ROLE_HOME = {
  admin: "/admin/dashboard",
  sales: "/sales/beranda",
} as const

// Nilai --background dari docs/DESIGN.md, untuk metadata viewport (tidak bisa memakai CSS variable).
export const THEME_COLOR = "#f2f8f7"

// Nilai --primary dan --primary-foreground dari docs/DESIGN.md, untuk ikon aplikasi
// (ImageResponse dan manifest tidak bisa memakai CSS variable).
export const BRAND_PRIMARY = "#258a84"
export const BRAND_ON_PRIMARY = "#ffffff"
