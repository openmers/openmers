import {
  type MessageBlock,
  messageBlocksSchema,
  unfinishedBlock,
} from "@openmers/contract/messageBlocks"
import { sanitizeHtml } from "../../lib/sanitize"
import { type MessageChannel, MessageError } from "./types"

/** A page of the shop or a web or mail address; anything else would run or lead nowhere. */
const LINK = /^(\/(?!\/)|#|https?:\/\/|mailto:|tel:|\{\{)/i

function checkedLink(url: string): string {
  if (url !== "" && !LINK.test(url))
    throw new MessageError("INVALID_INPUT", `"${url}" is not an address: use /page or https://…`)
  return url
}

/** The parts as they are kept: text without anything a mail must not carry, links that lead somewhere. */
export function checkedBlocks(blocks: readonly MessageBlock[]): MessageBlock[] {
  return messageBlocksSchema.parse(blocks).map((block) => {
    if (block.type === "text") return { ...block, html: sanitizeHtml(block.html).trim() }
    if (block.type === "button") return { ...block, url: checkedLink(block.url) }
    if (block.type === "image")
      return { ...block, src: checkedLink(block.src), url: checkedLink(block.url) }
    return block
  })
}

/** Why a message cannot go out yet, in words for the admin; null when it can. */
export function whyNotReady(message: {
  channel: MessageChannel
  subject: string
  blocks: readonly MessageBlock[]
}) {
  if (message.channel === "email" && message.subject.trim() === "") return "it has no subject"
  if (message.blocks.length === 0) return "it is empty"
  const open = unfinishedBlock(message.blocks)
  if (!open) return null
  if (open.type === "discount") return "choose the discount code"
  if (open.type === "image") return "choose the picture"
  if (open.type === "button") return "the button needs a text and an address"
  return "choose the products"
}
