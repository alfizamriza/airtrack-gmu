import Image from "next/image"
import { cn } from "cn"

// Logo MyRepublic Air × Global USK (public/images/logo-air.png, hasil pangkas dari Air.png).
// Tinggi bawaan 24 px (HP) / 28 px (laptop); lebar mengikuti rasio dan tidak melewati wadah.
export function BrandMark({ className }: { className?: string }) {
  return (
    <Image
      src="/images/logo-air.png"
      alt="MORA Air · MyRepublic Air × Global USK"
      width={1263}
      height={160}
      priority
      className={cn("h-6 w-auto max-w-full object-contain object-left md:h-7", className)}
    />
  )
}

// Lengkungan latar dekoratif: maksimal dua arc, primary opacity 6–8% (DESIGN.md 6)
export function BackgroundArcs({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("pointer-events-none absolute inset-0 h-full w-full", className)}
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      fill="none"
    >
      <circle cx="1180" cy="120" r="520" className="stroke-primary/[0.07]" strokeWidth="96" />
      <circle cx="120" cy="980" r="420" className="stroke-primary/[0.06]" strokeWidth="80" />
    </svg>
  )
}

// Blob organik mint di belakang gambar modem
export function MintBlob({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 600"
      className={cn("pointer-events-none absolute", className)}
    >
      <path
        className="fill-accent-mint/60"
        d="M421 79c62 41 113 111 117 187 4 77-39 159-101 214-62 55-142 82-219 69-77-13-150-66-182-139-32-72-23-164 19-232 42-69 117-114 196-124 61-8 108-16 170 25z"
      />
    </svg>
  )
}
