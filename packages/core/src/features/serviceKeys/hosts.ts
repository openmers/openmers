import { DomainError, registerDomainStatus } from "../../errors"

export type ServiceErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "FORBIDDEN" | "OFF" | "UNREACHABLE"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  FORBIDDEN: 403,
  OFF: 409,
  UNREACHABLE: 502,
} as const satisfies Record<ServiceErrorCode, number>
registerDomainStatus(STATUS)

export class ServiceError extends DomainError<ServiceErrorCode> {
  constructor(
    readonly code: ServiceErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

/** `api.example.com`, or `*.example.com` for every subdomain (not the domain itself). */
export const HOST = /^(\*\.)?([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/

/** Sorted and without doubles, so the same list always reads the same. */
export function cleanHosts(hosts: readonly string[]): string[] {
  const clean = [...new Set(hosts.map((host) => host.trim().toLowerCase()))].sort()
  const bad = clean.find((host) => host.length > 253 || !HOST.test(host))
  if (clean.length === 0 || bad !== undefined) {
    throw new ServiceError("INVALID_INPUT", `not a host name: ${bad ?? "(none)"}`)
  }
  return clean
}

export const hostAllowed = (host: string, hosts: readonly string[]): boolean =>
  hosts.some((entry) => (entry.startsWith("*.") ? host.endsWith(entry.slice(1)) : host === entry))
