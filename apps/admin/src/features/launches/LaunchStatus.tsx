import { StatusBadge } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { Launch } from "./launchForm"

const LOOK = {
  draft: { color: "grey", label: m.draft() },
  scheduled: { color: "orange", label: m.scheduled() },
  active: { color: "green", label: m.launch_active() },
  ended: { color: "grey", label: m.launch_ended() },
} as const

export function LaunchStatus({ status }: { status: Launch["status"] }) {
  const { color, label } = LOOK[status]
  return <StatusBadge color={color}>{label}</StatusBadge>
}
