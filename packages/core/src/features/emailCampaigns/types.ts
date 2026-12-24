import { DomainError, registerDomainStatus } from "../../errors"
import { sanitizeHtml } from "../../lib/sanitize"
import type { Platform } from "../../platform"

export type EmailCampaignStatus = "draft" | "scheduled" | "queued" | "sent" | "stopped"

export type EmailCampaignView = {
  publicId: string
  name: string
  subject: string
  body: string
  status: EmailCampaignStatus
  /** Only this group gets it; `name` is null once the group was deleted. */
  group: { id: string; name: string | null } | null
  /** When it was told to go out, if later than right away. */
  scheduledAt: number | null
  recipientCount: number
  pendingCount: number
  sentCount: number
  failedCount: number
  /** No longer reachable when their turn came: unsubscribed, bounced, erased. */
  skippedCount: number
  createdAt: number
  updatedAt: number
}

export type EmailCampaignErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "INVALID_STATE"

const STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  INVALID_STATE: 409,
} as const satisfies Record<EmailCampaignErrorCode, number>
registerDomainStatus(STATUS)

export class EmailCampaignError extends DomainError<EmailCampaignErrorCode> {
  constructor(
    readonly code: EmailCampaignErrorCode,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export const CAMPAIGN_LIMITS = { name: 200, subject: 200, body: 100_000 } as const

export function validateCampaignFields(input: { name?: string; subject?: string; body?: string }): {
  name?: string
  subject?: string
  body?: string
} {
  const out: { name?: string; subject?: string; body?: string } = {}
  if (input.name !== undefined) {
    const value = input.name.trim()
    if (value.length === 0) throw new EmailCampaignError("INVALID_INPUT", "name is required")
    if (value.length > CAMPAIGN_LIMITS.name)
      throw new EmailCampaignError("INVALID_INPUT", "name is too long")
    out.name = value
  }
  if (input.subject !== undefined) {
    const value = input.subject.trim()
    if (value.length === 0) throw new EmailCampaignError("INVALID_INPUT", "subject is required")
    if (value.length > CAMPAIGN_LIMITS.subject)
      throw new EmailCampaignError("INVALID_INPUT", "subject is too long")
    out.subject = value
  }
  if (input.body !== undefined) {
    const value = sanitizeHtml(input.body).trim()
    if (value.length === 0) throw new EmailCampaignError("INVALID_INPUT", "body is required")
    if (value.length > CAMPAIGN_LIMITS.body)
      throw new EmailCampaignError("INVALID_INPUT", "body is too long")
    out.body = value
  }
  return out
}

export type EmailCampaignPlatform = Pick<Platform, "atomic" | "db">
export type CampaignSendPlatform = Pick<
  Platform,
  "atomic" | "db" | "storage" | "secrets" | "outside"
>

/** A campaign is only found in its own sales channel. */
export type CampaignRef = { channelId: number; publicId: string }
