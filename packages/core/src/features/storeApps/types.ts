import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"
import type { AuditActor } from "../audit"

export type StoreAppErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "TAKEN"
  | "OFF"
  | "UNREACHABLE"

const STORE_APP_STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
  TAKEN: 409,
  OFF: 409,
  UNREACHABLE: 502,
} as const satisfies Record<StoreAppErrorCode, number>
registerDomainStatus(STORE_APP_STATUS)

export class StoreAppError extends DomainError<StoreAppErrorCode> {
  constructor(
    readonly code: StoreAppErrorCode,
    message: string,
  ) {
    super(message, STORE_APP_STATUS[code])
  }
}

export type StoreAppCtx = {
  platform: Pick<Platform, "db" | "atomic">
  now: number
  actor: AuditActor
  requestId?: string
}

/** File name → content hash. */
export type FileMap = Record<string, string>
