import type { CtxActor } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"

export type GiftCardStatus = "active" | "redeemed" | "void"

export type GiftCardView = {
  publicId: string
  amount: number
  currency: string
  note: string | null
  codeLast4: string
  status: GiftCardStatus
  expiresAt: number | null
  redeemedAt: number | null
  redeemedByCustomerId: string | null
  createdAt: number
}

export type GiftCardErrorCode = "INVALID_INPUT" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT"

const STATUS = {
  INVALID_INPUT: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
} as const satisfies Record<GiftCardErrorCode, number>
registerDomainStatus(STATUS)

export class GiftCardError extends DomainError<GiftCardErrorCode> {
  constructor(
    readonly code: GiftCardErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type GiftCardCtx = {
  platform: Pick<Platform, "atomic" | "batch" | "db">
  now: number
  actor: CtxActor
  requestId: string
  channelId: number
}
