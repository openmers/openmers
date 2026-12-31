import type { OfferAudience, OfferKind, OfferStatus } from "@openmers/contract"
import type { Ctx } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"

export type OfferErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "INVALID_STATE"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  INVALID_STATE: 409,
} as const satisfies Record<OfferErrorCode, number>
registerDomainStatus(STATUS)

export class OfferError extends DomainError<OfferErrorCode> {
  constructor(
    readonly code: OfferErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type OfferCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now" | "requestId" | "lang">

export type OfferFields = {
  name: string
  startsAt: number | null
  endsAt: number | null
  config: Record<string, unknown>
  audience: Partial<OfferAudience>
}

export type OfferStatsView = {
  views: number
  clicks: number
  closes: number
  signups: number
  /** What buyers said to each product offered after the order. */
  answers?: { accepted: number; declined: number }[]
}

export type OfferView = {
  publicId: string
  kind: OfferKind
  name: string
  status: OfferStatus
  startsAt: number | null
  endsAt: number | null
  config: Record<string, unknown>
  audience: OfferAudience
  stats: OfferStatsView
  createdAt: number
  updatedAt: number
}
