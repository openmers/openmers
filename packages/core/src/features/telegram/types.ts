import type { CtxActor } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"

const STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, INVALID_STATE: 409, NO_ANSWER: 409 } as const
registerDomainStatus(STATUS)

export class TelegramError extends DomainError<keyof typeof STATUS> {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string,
    /** Number Telegram gave its refusal. */
    readonly refusal?: number,
  ) {
    super(message, STATUS[code])
  }
}

export type TelegramPlatform = Pick<Platform, "atomic" | "db" | "outside" | "secrets">

export type TelegramCtx = {
  platform: TelegramPlatform
  channelId: number
  now: number
  actor: CtxActor
  requestId?: string
}
