import { Badge } from "@/components/ui/badge"
import type { Enums } from "@/types/database"

export function BatchStatusBadge({ status }: { status: Enums<"batch_status"> }) {
  return status === "terbuka" ? (
    <Badge variant="tint">Terbuka</Badge>
  ) : (
    <Badge variant="neutral">Selesai</Badge>
  )
}
