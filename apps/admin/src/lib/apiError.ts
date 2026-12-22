import type { ErrorCode } from "@openmers/contract"
import { RpcError } from "./api"

export type ApiErrorCode = ErrorCode | "NETWORK"
export type ApiError = { code: ApiErrorCode; message: string }

// shortcut: English-only messages, move to Lingui catalogs with admin i18n.
export const COMPANY_ORDER_NOT_ALLOWED_MESSAGE =
  "This customer's company cannot place orders (status or role)."

const messages: Record<ApiErrorCode, string> = {
  INVALID_INPUT: "Some fields are invalid.",
  TERMS_REQUIRED: "The terms consent is required.",
  UNAUTHENTICATED: "Your session has ended or the credentials are wrong.",
  FORBIDDEN: "You do not have permission for this action.",
  NOT_FOUND: "The record was not found.",
  CONFLICT: "The record was changed by someone else. Reload and try again.",
  RATE_LIMITED: "Too many requests. Wait a moment and try again.",
  TOO_MANY: "Daily AI limit reached",
  CHANNEL_UNKNOWN: "The selected channel is unknown.",
  INSUFFICIENT_STOCK: "Not enough stock.",
  IDEMPOTENCY_MISMATCH: "This request was already sent with different data.",
  CART_CHANGED: "The cart changed.",
  COUPON_EXHAUSTED: "The coupon is no longer available (limit reached, disabled or expired).",
  INVALID_TRANSITION: "This status change is not allowed.",
  REFUND_EXCEEDS: "The refund exceeds the captured amount.",
  COMPANY_ORDER_NOT_ALLOWED: COMPANY_ORDER_NOT_ALLOWED_MESSAGE,
  DOMAIN_LOCKED: "This domain keeps the store or this admin reachable and cannot be removed.",
  SETUP_REQUIRED: "The store is not set up yet.",
  SETUP_DONE: "Setup is already complete.",
  INTERNAL: "Something went wrong on the server.",
  NETWORK: "The server could not be reached.",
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
  const label = words && `${words.charAt(0).toUpperCase()}${words.slice(1)}: `
  return `${label}${issue.message}.`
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
  const text = message.charAt(0).toUpperCase() + message.slice(1)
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
  return code === "FORBIDDEN"
    ? "This customer also belongs to channels you cannot manage."
    : message
}

export function apiErrorCode(error: unknown): ApiErrorCode {
  return toApiError(error).code
}

/** A lost write race (someone else saved first), unlike a `CONFLICT` such as a handle already in use. */
export function isStaleWrite(error: unknown): boolean {
  const { code, message } = toApiError(error)
  return code === "CONFLICT" && message === messages.CONFLICT
}
