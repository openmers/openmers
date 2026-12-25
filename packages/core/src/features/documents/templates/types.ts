import type { Ctx } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { PickListField } from "../pickList/fields"

export type DocumentTemplateErrorCode = "INVALID_INPUT" | "NOT_FOUND"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
} as const satisfies Record<DocumentTemplateErrorCode, number>
registerDomainStatus(STATUS)

export class DocumentTemplateError extends DomainError<DocumentTemplateErrorCode> {
  constructor(
    readonly code: DocumentTemplateErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type TemplateCtx = Pick<Ctx, "platform" | "channel" | "actor" | "now" | "requestId" | "lang">

export const BUILT_IN_TEMPLATES = [
  "pick_list",
  "packing_slip",
  "order_summary",
  "delivery_note",
] as const

export type BuiltInTemplate = (typeof BUILT_IN_TEMPLATES)[number]

export type DocumentTemplateSummary = {
  /** The kind of a built-in document, or the id of one the shop added. */
  id: string
  kind: BuiltInTemplate | "custom"
  /** Only for one the shop added. */
  name: string | null
  /** Whether a built-in one was changed. */
  customized: boolean
  updatedAt: number | null
}

export type DocumentTemplateView = DocumentTemplateSummary & {
  /** The body with its variables; `null` for the pick list. */
  html: string | null
  /** Columns of the pick list, in order; `null` for the others. */
  fields: PickListField[] | null
  variables: string[]
}

export type TemplateContent = { name?: string; html?: string; fields?: PickListField[] }
