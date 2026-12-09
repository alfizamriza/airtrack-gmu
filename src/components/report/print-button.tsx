"use client"

import { Download } from "lucide-react"
import { Button } from "@/components/ui/button"

// Unduh PDF lewat dialog cetak browser (pilih "Simpan sebagai PDF").
// Tata letak A4 landscape diatur di globals.css (@page) dan kelas print:.
export function PrintButton({ variant = "outline" }: { variant?: "default" | "outline" }) {
  return (
    <Button variant={variant} onClick={() => window.print()} className="print:hidden">
      <Download /> Unduh PDF
    </Button>
  )
}
