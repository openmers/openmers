import type { Ctx } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"

export type LaunchErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT" | "INVALID_STATE"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INVALID_STATE: 409,
} as const satisfies Record<LaunchErrorCode, number>
registerDomainStatus(STATUS)

export class LaunchError extends DomainError<LaunchErrorCode> {
  constructor(
    readonly code: LaunchErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type LaunchCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now" | "requestId" | "lang">

export type LaunchStatus = "draft" | "scheduled" | "active" | "ended"

export type LaunchFields = {
  name: string
  /** Empty: as soon as it is scheduled. */
  startsAt: number | null
  /** Empty: the changes stay. */
  endsAt: number | null
  promotions: string[]
  priceLists: string[]
  /** Theme settings that change; the others keep following the shop's own. */
  theme: Record<string, unknown>
}

type Named = { publicId: string; name: string | null }

export type LaunchView = Omit<LaunchFields, "promotions" | "priceLists"> & {
  publicId: string
  status: LaunchStatus
  /** `name` null: deleted since. */
  promotions: Named[]
  priceLists: Named[]
  createdAt: number
  updatedAt: number
}
