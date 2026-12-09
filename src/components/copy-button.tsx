"use client"

import * as React from "react"
import { Check, Copy } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

// Salin teks ke clipboard. Cadangan untuk browser tanpa navigator.clipboard (HTTP / WebView lama).
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // lanjut ke cara lama
  }
  const el = document.createElement("textarea")
  el.value = text
  el.setAttribute("readonly", "")
  el.style.position = "fixed"
  el.style.opacity = "0"
  document.body.appendChild(el)
  el.select()
  let ok = false
  try {
    ok = document.execCommand("copy")
  } catch {
    ok = false
  }
  document.body.removeChild(el)
  return ok
}

export function CopyButton({
  text,
  label,
  successMessage = "Teks disalin.",
  variant = "outline",
  disabled,
}: {
  text: string
  label: string
  successMessage?: string
  variant?: "default" | "outline" | "ghost"
  disabled?: boolean
}) {
  const [copied, setCopied] = React.useState(false)

  async function onClick() {
    const ok = await copyText(text)
    if (ok) {
      toast.success(successMessage)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } else {
      toast.error("Teks gagal disalin. Salin manual dari pratinjau.")
    }
  }

  return (
    <Button variant={variant} onClick={onClick} disabled={disabled}>
      {copied ? <Check /> : <Copy />} {label}
    </Button>
  )
}
