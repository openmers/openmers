import type { CtxActor } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { Platform } from "../../../platform"

export type OrderTagErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "LIMIT_EXCEEDED"

const TAG_STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  LIMIT_EXCEEDED: 409,
} as const satisfies Record<OrderTagErrorCode, number>
registerDomainStatus(TAG_STATUS)

/** Expected tag errors carry a stable `code` (same pattern as order notes). */
export class OrderTagError extends DomainError<OrderTagErrorCode> {
  constructor(
    readonly code: OrderTagErrorCode,
    message: string,
  ) {
    super(message, TAG_STATUS[code])
  }
}

/** The `Ctx` part of tag writes: channel-scoped, audited like the other admin writes. */
export type OrderTagCtx = {
  platform: Pick<Platform, "atomic" | "batch" | "db">
  now: number
  actor: CtxActor
  requestId: string
  channelId: number
}
