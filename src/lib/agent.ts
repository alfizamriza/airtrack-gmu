import type { Enums } from "@/types/database"

export type AgentRecruitStatus = Enums<"agent_recruit_status">

export const AGENT_STATUS_LABEL: Record<AgentRecruitStatus, string> = {
  calon: "Menunggu verifikasi",
  terverifikasi: "Terverifikasi",
  ditolak: "Ditolak",
}

export const AGENT_STATUS_VARIANT: Record<AgentRecruitStatus, "warning" | "success" | "neutral"> = {
  calon: "warning",
  terverifikasi: "success",
  ditolak: "neutral",
}
