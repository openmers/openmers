import type { Ctx } from "../../ctx"
import { DomainError } from "../../errors"

const STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, CONFLICT: 409 } as const

export class MarketingError extends DomainError<keyof typeof STATUS> {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type MarketingCtx = Pick<
  Ctx,
  "platform" | "channel" | "actor" | "now" | "requestId" | "lang"
>

export type MarketingFields = {
  name: string
  /** Other `utm_campaign` names counted for it. */
  also: string[]
  /** One without a known `code` is new and gets one. */
  links: { code?: string; path: string; source: string }[]
}
