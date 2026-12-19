import { AppError } from "../types"

/** The channel shape this needs; structural so `apps` does not depend on `channels`. */
type ChannelDomains = {
  domains: readonly { domain: string; isPrimary: boolean }[]
}

export type AppSessionIssuerInput = {
  /** Configured public origin (`OPENMERS_PUBLIC_URL`); wins over the channel domain. */
  publicUrl?: string
  /** Channel resolved for the request; only its domains are read. */
  channel: ChannelDomains
}

/**
 * Origin the app session `iss` is bound to: the configured public URL when present, otherwise the
 * channel's primary domain. The request `Host` header is never an input.
 */
export function appSessionIssuer(input: AppSessionIssuerInput): string {
  const notConfigured = () =>
    new AppError("INVALID_APP_SESSION", "app session origin is not configured")
  if (input.publicUrl?.trim()) {
    try {
      return new URL(input.publicUrl).origin
    } catch {
      throw notConfigured()
    }
  }
  const primary = input.channel.domains.find((domain) => domain.isPrimary)
  if (!primary) throw notConfigured()
  return `https://${primary.domain}`
}
