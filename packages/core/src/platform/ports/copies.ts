import type { Platform } from "../types"

/** A second database with the shop's data, for one trial. Nothing written there reaches the shop. */
export type DatabaseCopy = Pick<Platform, "db" | "readDb" | "atomic" | "batch"> & {
  /** Throws the copy away. */
  close(): Promise<void>
}

/** Makes throw-away copies of the database, one at a time; throws `CopyError` when it cannot. */
export type Copies = { open(): Promise<DatabaseCopy> }

/** Why there is no copy now, in words for the admin. */
export class CopyError extends Error {}

/**
 * Tables a copy starts without: keys and sessions that must not exist twice, and what would drown the
 * trial's own traces (`audit_log`, `outbox`). No other table points to them.
 */
export const LEFT_OUT_OF_COPIES = [
  "secrets",
  "service_keys",
  "accounts",
  "admin_accounts",
  "admin_passkeys",
  "admin_two_factors",
  "admin_verifications",
  "admin_sessions",
  "admin_invites",
  "auth_handoffs",
  "auth_verifications",
  "passkeys",
  "password_reset_tokens",
  "phone_codes",
  "sessions",
  "two_factors",
  "order_guest_access",
  "agent_tool_calls",
  "agent_messages",
  "audit_anchors",
  "audit_log",
  "idempotency_keys",
  "notification_log",
  "outbox",
  "scheduled_runs",
] as const
