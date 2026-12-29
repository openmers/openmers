import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"
import { checkedBlocks, type MessageChannel } from "../messages"

export type EmailCampaignStatus = "draft" | "scheduled" | "queued" | "sent" | "stopped"

export type EmailCampaignView = {
  publicId: string
  name: string
  channel: MessageChannel
  /** Stands for the name where the way it is sent knows no subject. */
  subject: string
  previewText: string
  blocks: MessageBlock[]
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

export const CAMPAIGN_LIMITS = { name: 200, subject: 200 } as const

export type CampaignFields = {
  name: string
  subject: string
  /** Shown after the subject in the list of a mail program. */
  previewText: string
  blocks: MessageBlock[]
}

export function validateCampaignFields(input: Partial<CampaignFields>): Partial<CampaignFields> {
  const out: Partial<CampaignFields> = {}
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
  if (input.previewText !== undefined) out.previewText = input.previewText.trim()
  if (input.blocks !== undefined) out.blocks = checkedBlocks(input.blocks)
  return out
}

export type EmailCampaignPlatform = Pick<Platform, "atomic" | "db">
export type CampaignSendPlatform = Pick<
  Platform,
  "atomic" | "batch" | "db" | "storage" | "secrets" | "outside"
>

/** A campaign is only found in its own sales channel. */
export type CampaignRef = { channelId: number; publicId: string }
