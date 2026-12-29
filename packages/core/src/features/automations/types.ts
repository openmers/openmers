import type { MessageBlock } from "@openmers/contract/messageBlocks"
import type { automationTriggers, messageChannels } from "@openmers/db"
import type { CtxActor } from "../../ctx"
import { DomainError, registerDomainStatus } from "../../errors"
import type { Platform } from "../../platform"
import type { DeliveryOptions } from "../notify"

export type AutomationTrigger = (typeof automationTriggers)[number]
export type MessageChannel = (typeof messageChannels)[number]

/** A year; longer waits are a mistake. */
export const AUTOMATION_WAIT_MAX_HOURS = 8_760
export const AUTOMATION_MESSAGES_MAX = 10
export const HOUR_MS = 3_600_000

/** One message as it is written; the wait counts from the message before it, or from the start. */
export type MessageInput = {
  /** A message that is already there; without one it is new. */
  id?: string
  channel: MessageChannel
  active: boolean
  waitHours: number
  orderNumber: number | null
  unlessOrdered: boolean
  subject: string
  previewText: string
  blocks: MessageBlock[]
}

/** What the messages of a range brought. Sales are order totals per currency, never added up. */
export type AutomationFigures = {
  sent: number
  /** Visitors who came through its links. */
  clicks: number
  orders: number
  sales: { currency: string; amount: number }[]
}

export type AutomationMessage = Required<MessageInput> & { figures: AutomationFigures }

export type Automation = {
  id: string
  name: string
  trigger: AutomationTrigger
  /** Customer group of `group_joined`; `name` is null once it was deleted. */
  group: { id: string; name: string | null } | null
  enabled: boolean
  messages: AutomationMessage[]
  figures: AutomationFigures
  createdAt: number
  updatedAt: number
}

const STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, INVALID_STATE: 409 } as const
registerDomainStatus(STATUS)

export class AutomationError extends DomainError<keyof typeof STATUS> {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}

export type AutomationCtx = {
  platform: Platform
  channelId: number
  now: number
  delivery: DeliveryOptions
  actor: CtxActor
  requestId?: string
}

/** `utm_campaign` in the links of a message; its visitors and orders are counted by it. */
export const messageCampaign = (messageId: number) => `automation-${messageId}`
