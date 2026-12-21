import type { CtxActor } from "../../ctx"
import type { Ctx } from "../../ctx/types"
import { DomainError, registerDomainStatus } from "../../errors"

export type MarketErrorCode = "MARKET_INVALID" | "MARKET_CONFLICT" | "MARKET_NOT_FOUND"
const STATUS = { MARKET_INVALID: 400, MARKET_CONFLICT: 409, MARKET_NOT_FOUND: 404 } as const
registerDomainStatus(STATUS)

export class MarketError extends DomainError<MarketErrorCode> {
  constructor(
    readonly code: MarketErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type MarketInput = {
  name: string
  currency: string
  lang: string
  enabled?: boolean
  position?: number
}

export type MarketPatch = Partial<MarketInput>

export type MarketView = {
  id: string
  name: string
  currency: string
  lang: string
  enabled: boolean
  position: number
  pricedVariantCount: number
}

export type MarketsCtx = Pick<Ctx, "platform" | "channel" | "now" | "requestId"> & {
  /** Absent for internal callers; audited as the system then. */
  actor?: CtxActor
}
