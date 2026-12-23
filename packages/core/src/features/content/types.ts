import type { Ctx } from "../../ctx/types"
import { DomainError, registerDomainStatus } from "../../errors"

export type ContentErrorCode = "CONTENT_NOT_FOUND" | "CONTENT_CONFLICT" | "CONTENT_IN_USE"
const STATUS = { CONTENT_NOT_FOUND: 404, CONTENT_CONFLICT: 409, CONTENT_IN_USE: 409 } as const
registerDomainStatus(STATUS)

export class ContentError extends DomainError<ContentErrorCode> {
  constructor(
    readonly code: ContentErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type ContentCtx = Pick<Ctx, "platform" | "actor" | "now" | "requestId">

export type ContentType = { id: `cty_${string}`; handle: string; name: string; entries: number }
export type EntryStatus = "draft" | "active"
export type ContentEntry = {
  id: string
  typeId: string
  handle: string
  name: string
  status: EntryStatus
  customFields: Record<string, unknown>
  version: number
  updatedAt: number
}
export type EntryInput = {
  name: string
  /** Missing means "make one from the name". */
  handle?: string
  status?: EntryStatus
  customFields?: Record<string, unknown>
}
