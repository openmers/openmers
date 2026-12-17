import type { CtxActor } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"

export type StoreCreditEntryView = {
  id: number
  publicId: string
  amount: number
  currency: string
  reason: string
  orderId: number | null
  createdBy: number | null
  createdAt: number
}

export type StoreCreditErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
} as const satisfies Record<StoreCreditErrorCode, number>
registerDomainStatus(STATUS)

export class StoreCreditError extends DomainError<StoreCreditErrorCode> {
  constructor(
    readonly code: StoreCreditErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type StoreCreditCtx = {
  platform: Pick<Platform, "atomic" | "batch" | "db">
  now: number
  actor: CtxActor
  requestId: string
  channelId: number
}
