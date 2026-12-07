import type { Metadata } from "next"
import { KeyRound } from "lucide-react"
import { BrandMark } from "@/components/brand"
import { LogoutButton } from "@/components/logout-button"
import { PasswordForm } from "./password-form"

export const metadata: Metadata = { title: "Ganti password" }

// Akses dijaga proxy.ts (harus login). Action memeriksa ulang sesi.
export default function ChangePasswordPage() {
  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-4 py-4 md:px-8">
        <BrandMark />
        <LogoutButton compact />
      </header>

      <div className="flex flex-1 items-start justify-center px-4 pt-4 pb-10 md:items-center md:pt-0">
        <section
          aria-labelledby="pw-title"
          className="w-full max-w-md rounded-3xl border border-border bg-card p-5 md:p-6"
        >
          <span className="mb-4 flex size-11 items-center justify-center rounded-full bg-tint text-primary-strong">
            <KeyRound className="size-5" />
          </span>
          <h1 id="pw-title" className="text-2xl font-semibold tracking-tight text-ink md:text-3xl">
            Ganti password
          </h1>
          <p className="mt-2 mb-6 text-muted-foreground">
            Buat password baru sebelum memakai aplikasi. Password ini hanya Anda yang tahu.
          </p>
          <PasswordForm />
        </section>
      </div>
    </main>
  )
}
