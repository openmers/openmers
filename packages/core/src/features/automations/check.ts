import {
  type MessageBlock,
  messageBlocksSchema,
  unfinishedBlock,
} from "@openmers/contract/messageBlocks"
import { sanitizeHtml } from "../../lib/sanitize"
import { groupIdOf } from "../emailCampaigns"
import { marketingMailBlocker } from "../notify"
import {
  AUTOMATION_MESSAGES_MAX,
  AUTOMATION_WAIT_MAX_HOURS,
  type AutomationCtx,
  AutomationError,
  type AutomationTrigger,
  type MessageInput,
} from "./types"

/** A page of the shop or a web or mail address; anything else would run or lead nowhere. */
const LINK = /^(\/(?!\/)|#|https?:\/\/|mailto:|tel:|\{\{)/i

function checkedLink(url: string): string {
  if (url !== "" && !LINK.test(url))
    throw new AutomationError("INVALID_INPUT", `"${url}" is not an address: use /page or https://…`)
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

export function checkedMessages(messages: readonly MessageInput[]): MessageInput[] {
  if (messages.length === 0 || messages.length > AUTOMATION_MESSAGES_MAX)
    throw new AutomationError(
      "INVALID_INPUT",
      `an automation has 1 to ${AUTOMATION_MESSAGES_MAX} messages`,
    )
  return messages.map((message) => {
    const { waitHours, orderNumber } = message
    if (!Number.isInteger(waitHours) || waitHours < 0 || waitHours > AUTOMATION_WAIT_MAX_HOURS)
      throw new AutomationError("INVALID_INPUT", "the wait must be between 0 hours and a year")
    if (orderNumber !== null && (!Number.isInteger(orderNumber) || orderNumber < 1))
      throw new AutomationError("INVALID_INPUT", "the order must be 1 for the first, 2, 3 …")
    return {
      ...message,
      subject: message.subject.trim(),
      previewText: message.previewText.trim(),
      blocks: checkedBlocks(message.blocks),
    }
  })
}

/** Refuses to turn on what could not go out, in words for the admin. */
export async function assertReady(
  ctx: AutomationCtx,
  automation: { trigger: AutomationTrigger; groupId: number | null },
  messages: readonly MessageInput[],
): Promise<void> {
  const refuse = (why: string) => {
    throw new AutomationError("INVALID_STATE", why)
  }
  const active = messages.filter((message) => message.active)
  if (active.length === 0) refuse("Every message is turned off")
  if (automation.trigger === "group_joined" && automation.groupId === null)
    refuse("Choose the customer group first")
  for (const message of active) {
    const at = `Message ${messages.indexOf(message) + 1}`
    if (message.subject === "") refuse(`${at} has no subject`)
    if (message.blocks.length === 0) refuse(`${at} is empty`)
    const open = unfinishedBlock(message.blocks)
    if (open?.type === "discount") refuse(`${at}: choose the discount code`)
    if (open?.type === "image") refuse(`${at}: choose the picture`)
    if (open?.type === "button") refuse(`${at}: the button needs a text and an address`)
    if (open) refuse(`${at}: choose the products`)
  }
  const blocker = await marketingMailBlocker(ctx.platform, ctx.channelId, ctx.delivery)
  if (blocker) refuse(blocker)
}

/** Internal id of the group a `group_joined` automation waits at. */
export async function checkedGroup(
  ctx: AutomationCtx,
  trigger: AutomationTrigger,
  group: string | null,
): Promise<number | null> {
  return trigger === "group_joined" ? groupIdOf(ctx.platform, group) : null
}
