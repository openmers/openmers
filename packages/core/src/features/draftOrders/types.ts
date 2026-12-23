import type { Ctx } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"
import type { CartAddress, CartDraft } from "../cart"

const STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, CONFLICT: 409 } as const
export type DraftOrderErrorCode = keyof typeof STATUS
registerDomainStatus(STATUS)

export class DraftOrderError extends DomainError<DraftOrderErrorCode> {
  constructor(
    readonly code: DraftOrderErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type DraftOrderCtx = Pick<
  Ctx,
  "platform" | "channel" | "actor" | "now" | "requestId" | "lang"
>

export type DraftLineInput = {
  /** A variant of the catalog, or `null` for an item that is not in it. */
  variantId: number | null
  /** Name of an item that is not in the catalog. */
  name?: string
  /** Such an item has to be delivered. */
  physical?: boolean
  quantity: number
  /** Agreed price of one, in minor units; `null` takes the shop's price (`agreeDraftPrices`). */
  unitPrice: number | null
}

export type DraftOrderInput = {
  customerId: number | null
  email: string | null
  currency: string
  lines: DraftLineInput[]
  discount: CartDraft["discount"]
  shippingMethodId: number | null
  shippingAmount: number | null
  shippingAddress: CartAddress | null
  billingAddress: CartAddress | null
  note: string | null
}

export const DRAFT_ORDER_MAX_LINES = 100
export const draftOrderNumber = (seq: number) => `D-${seq}`
