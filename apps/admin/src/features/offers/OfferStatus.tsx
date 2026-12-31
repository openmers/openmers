import { StatusBadge } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { Offer } from "./kinds"

const LOOK = {
  draft: { color: "grey", label: m.draft() },
  scheduled: { color: "orange", label: m.scheduled() },
  live: { color: "green", label: m.offers_live() },
  paused: { color: "grey", label: m.offers_paused() },
  ended: { color: "grey", label: m.offers_ended() },
} as const

export function OfferStatus({ status }: { status: Offer["status"] }) {
  const { color, label } = LOOK[status]
  return <StatusBadge color={color}>{label}</StatusBadge>
}
