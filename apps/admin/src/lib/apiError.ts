import type { ErrorCode } from "@openmers/contract"
import { m } from "../paraglide/messages.js"
import { RpcError } from "./api"
import { serverText } from "./serverText"

export type ApiErrorCode = ErrorCode | "NETWORK"
export type ApiError = { code: ApiErrorCode; message: string }

export const COMPANY_ORDER_NOT_ALLOWED_MESSAGE =
  m.this_customers_company_cannot_place_orders_status_or()

const messages: Record<ApiErrorCode, string> = {
  INVALID_INPUT: m.some_fields_are_invalid(),
  TERMS_REQUIRED: m.the_terms_consent_is_required(),
  UNAUTHENTICATED: m.your_session_has_ended_or_the_credentials_are(),
  FORBIDDEN: m.you_do_not_have_permission_for_this_action(),
  NOT_FOUND: m.the_record_was_not_found(),
  CONFLICT: m.the_record_was_changed_by_someone_else_reload(),
  RATE_LIMITED: m.too_many_requests_wait_a_moment_and_try(),
  TOO_MANY: m.daily_ai_limit_reached(),
  CHANNEL_UNKNOWN: m.the_selected_channel_is_unknown(),
  INSUFFICIENT_STOCK: m.not_enough_stock(),
  IDEMPOTENCY_MISMATCH: m.this_request_was_already_sent_with_different_data(),
  CART_CHANGED: m.the_cart_changed(),
  COUPON_EXHAUSTED: m.the_coupon_is_no_longer_available_limit_reached(),
  INVALID_TRANSITION: m.this_status_change_is_not_allowed(),
  REFUND_EXCEEDS: m.the_refund_exceeds_the_captured_amount(),
  COMPANY_ORDER_NOT_ALLOWED: COMPANY_ORDER_NOT_ALLOWED_MESSAGE,
  APPROVAL_REQUIRED: m.an_approver_of_the_company_has_to_agree(),
  DOMAIN_LOCKED: m.this_domain_keeps_the_store_or_this_admin(),
  SETUP_REQUIRED: m.the_store_is_not_set_up_yet(),
  SETUP_DONE: m.setup_is_already_complete(),
  INTERNAL: m.something_went_wrong_on_the_server(),
  NETWORK: m.the_server_could_not_be_reached(),
}

// Transport-level codes (e.g. input validation's BAD_REQUEST) mapped to contract codes.
const aliases: Record<string, ErrorCode> = {
  BAD_REQUEST: "INVALID_INPUT",
  UNAUTHORIZED: "UNAUTHENTICATED",
  TOO_MANY_REQUESTS: "RATE_LIMITED",
  INTERNAL_SERVER_ERROR: "INTERNAL",
}

function knownCode(code: unknown): ErrorCode | undefined {
  if (typeof code !== "string") return undefined
  // `messages` lists every contract code; a type-only contract import keeps zod out of the bundle.
  if (code !== "NETWORK" && Object.hasOwn(messages, code)) return code as ErrorCode
  return aliases[code]
}

// Codes whose own text says less than the reason the server sends.
const VAGUE = new Set<ApiErrorCode>(["INVALID_INPUT", "CONFLICT", "INTERNAL"])

/** `Contact email: Invalid email address.` from the first field the input check refused. */
function invalidField(data: unknown): string | undefined {
  const { issues } = (data ?? {}) as { issues?: { path: unknown[]; message: string }[] }
  const issue = issues?.[0]
  if (!issue) return
  const name = String(issue.path.findLast((part) => typeof part === "string") ?? "")
  const words = name.replace(/([A-Z])/g, " $1").toLowerCase()
  const label = words && serverText(`${words.charAt(0).toUpperCase()}${words.slice(1)}`)
  const reason = serverText(issue.message) ?? serverText(`${issue.message}.`)
  if (!reason) return
  return `${label ? `${label}: ` : ""}${reason.replace(/\.$/, "")}.`
}

/** The server's reason for a refusal (4xx), when it is one readable line; otherwise undefined. */
function refusalReason(error: RpcError, code: ApiErrorCode): string | undefined {
  const { status = 0, message } = error
  if (error.code === "BAD_REQUEST") return invalidField(error.data)
  if (!VAGUE.has(code) || status < 400 || status > 499) return
  if (message.length > 200 || /[\n{[]/.test(message)) return
  // An error sent without a text carries its code: "LEGAL_HOLD" or "Legal Hold".
  if (message.toUpperCase().replaceAll(" ", "_") === error.code) return
  // A lost write race: "Reload and try again" is the useful part.
  if (code === "CONFLICT" && /\bchanged\b/.test(message)) return
  const known = serverText(message)
  if (!known) return
  const text = known.charAt(0).toUpperCase() + known.slice(1)
  return /[.!?]$/.test(text) ? text : `${text}.`
}

/** Any thrown value → a contract error code plus a user-facing message; a crash shows no server text. */
export function toApiError(error: unknown): ApiError {
  let code: ApiErrorCode = "INTERNAL"
  if (error instanceof RpcError) {
    code = knownCode(error.code) ?? "INTERNAL"
    return { code, message: refusalReason(error, code) ?? messages[code] }
  }
  if (error instanceof TypeError) code = "NETWORK"
  return { code, message: messages[code] }
}

/** Customer writes are only offered with `customers:write`, so a refusal means a shared record. */
export function customerWriteMessage(error: unknown): string {
  const { code, message } = toApiError(error)
  return code === "FORBIDDEN" ? m.this_customer_also_belongs_to_channels_you_cannot() : message
}

export function apiErrorCode(error: unknown): ApiErrorCode {
  return toApiError(error).code
}

/** A lost write race (someone else saved first), unlike a `CONFLICT` such as a handle already in use. */
export function isStaleWrite(error: unknown): boolean {
  const { code, message } = toApiError(error)
  return code === "CONFLICT" && message === messages.CONFLICT
}
