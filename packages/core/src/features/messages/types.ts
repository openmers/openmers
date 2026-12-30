import type { MessageBlock } from "@openmers/contract/messageBlocks"
import type { messageChannels } from "@openmers/db"
import { DomainError, registerDomainStatus } from "../../errors"

export type MessageChannel = (typeof messageChannels)[number]

/** What a message says, wherever it is sent from. */
export type MessageContent = {
  channel: MessageChannel
  subject: string
  previewText: string
  blocks: MessageBlock[]
}

const STATUS = { INVALID_INPUT: 400, NOT_FOUND: 404, INVALID_STATE: 409 } as const
registerDomainStatus(STATUS)

export class MessageError extends DomainError<keyof typeof STATUS> {
  constructor(
    readonly code: keyof typeof STATUS,
    message: string,
  ) {
    super(message, STATUS[code])
  }
}
