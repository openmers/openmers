import { groupIdOf } from "../emailCampaigns"
import { checkedBlocks, smsBlocker, whyNotReady } from "../messages"
import { marketingMailBlocker } from "../notify"
import { whatsappBlocker } from "../whatsapp"
import {
  AUTOMATION_MESSAGES_MAX,
  AUTOMATION_WAIT_MAX_HOURS,
  type AutomationCtx,
  AutomationError,
  type AutomationTrigger,
  type MessageInput,
} from "./types"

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
    const why = whyNotReady(message)
    if (why) refuse(`Message ${messages.indexOf(message) + 1}: ${why}`)
  }
  const { platform: p, channelId, delivery } = ctx
  const uses = (channel: MessageInput["channel"]) => active.some((one) => one.channel === channel)
  const blocker =
    (uses("email") && (await marketingMailBlocker(p, channelId, delivery))) ||
    (uses("whatsapp") &&
      (await whatsappBlocker(
        p,
        channelId,
        active.filter((one) => one.channel === "whatsapp").map((one) => one.blocks),
        { urls: delivery.urls, now: ctx.now, mayWait: true },
      ))) ||
    (uses("sms") &&
      (await smsBlocker(
        p,
        channelId,
        active.filter((one) => one.channel === "sms").map((one) => one.blocks),
        delivery,
        ctx.now,
      )))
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
