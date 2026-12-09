import type { Metadata } from "next"
import Image from "next/image"
import { PackageCheck, ScanLine, Truck } from "lucide-react"
import { BackgroundArcs, BrandMark, MintBlob } from "@/components/brand"
import { LoginForm } from "./login-form"

export const metadata: Metadata = { title: "Masuk" }

function FloatingCard({
  icon: Icon,
  title,
  caption,
  className,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  caption: string
  className?: string
}) {
  return (
    <div
      className={`absolute flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-[0_1px_2px_rgb(15_58_55/0.04)] motion-safe:animate-[float_6s_ease-in-out_infinite] ${className ?? ""}`}
    >
      <span className="flex size-9 items-center justify-center rounded-full bg-tint text-primary-strong">
        <Icon className="size-5" />
      </span>
      <span className="flex flex-col">
        <span className="text-sm font-medium text-ink">{title}</span>
        <span className="text-[13px] text-muted-foreground">{caption}</span>
      </span>
    </div>
  )
}

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-background">
      <BackgroundArcs className="-z-10" />

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-4 py-6 md:px-8 md:py-10">
        <BrandMark className="h-8 md:h-10" />

        <div className="grid flex-1 items-center gap-8 py-6 md:grid-cols-2 md:gap-12 md:py-10">
          {/* Gambar: kecil di atas pada HP, kolom kanan pada desktop */}
          <div className="relative mx-auto flex aspect-square w-40 items-center justify-center md:order-2 md:w-full md:max-w-[520px]">
            <MintBlob className="inset-0 h-full w-full" />
            <Image
              src="/images/mora-air-modem.png"
              alt="Modem MyRepublic Air"
              width={1024}
              height={1536}
              priority
              sizes="(min-width: 768px) 340px, 110px"
              className="relative h-[88%] w-auto object-contain"
            />
            <div aria-hidden="true" className="hidden md:block">
              <FloatingCard
                icon={ScanLine}
                title="Scan SN"
                caption="Masuk gudang"
                className="top-[14%] -left-2"
              />
              <FloatingCard
                icon={Truck}
                title="Serah terima"
                caption="Gudang ke sales"
                className="top-[48%] -right-4 [animation-delay:1.5s]"
              />
              <FloatingCard
                icon={PackageCheck}
                title="Terpasang"
                caption="Di rumah pelanggan"
                className="bottom-[10%] left-[6%] [animation-delay:3s]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-6 md:order-1">
            <span className="w-fit rounded-full bg-tint px-3 py-1 text-[13px] font-medium text-primary-strong">
              PT Global Mandiri USK
            </span>
            <div className="flex flex-col gap-3">
              <h1 className="text-[32px] leading-[1.05] font-semibold tracking-tight text-ink md:text-[56px]">
                Lacak setiap modem, dari gudang sampai pelanggan.
              </h1>
              <p className="text-muted-foreground">
                Tracking Modem MyRepublic Air · GMU
              </p>
            </div>

            <section
              aria-labelledby="login-title"
              className="w-full max-w-md rounded-3xl border border-border bg-card p-5 md:p-6"
            >
              <h2 id="login-title" className="mb-5 text-lg font-semibold tracking-tight text-ink">
                Masuk ke akun Anda
              </h2>
              <LoginForm />
            </section>
          </div>
        </div>
      </div>
    </main>
  )
}
