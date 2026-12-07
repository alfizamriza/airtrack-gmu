import { Badge } from "@/components/ui/badge"
import type { Enums } from "@/types/database"

export function BatchStatusBadge({ status }: { status: Enums<"batch_status"> }) {
  return status === "terbuka" ? (
    <Badge variant="tint">Terbuka</Badge>
  ) : (
    <Badge variant="neutral">Selesai</Badge>
  )
}

// F-09: selisih diharapkan vs discan
export function DiffBadge({ expected, scanned }: { expected: number; scanned: number }) {
  const diff = scanned - expected
  if (diff === 0) return <Badge variant="success">Cocok</Badge>
  if (diff < 0) return <Badge variant="warning">Kurang {Math.abs(diff)}</Badge>
  return <Badge variant="danger">Lebih {diff}</Badge>
}
