import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { messageBlocksSchema } from "../shared/messageBlocks"

// The WhatsApp number the current sales channel writes marketing messages from: a business number of
// Meta's WhatsApp Cloud API, reached with an app of the shop owner's own.

export const whatsappStatusSchema = z.object({
  /** off: not connected; on: messages go out; error: Meta does not take the key, or does not answer. */
  state: z.enum(["off", "on", "error"]),
  phone: z.string().nullable(),
  /** Name Meta shows for the number. */
  name: z.string().nullable(),
  /** Meta tells the shop about answers, so whoever writes STOP gets nothing more. */
  hears: z.boolean(),
  /** What is wrong when the state is `error`. */
  problem: z.string().nullable(),
  /** Why the last message that did not arrive within a day failed. */
  failure: z.string().nullable(),
})

/** Meta approves every text before it goes to somebody who did not write first. */
export const whatsappApprovalSchema = z.object({
  /** none: not handed in yet; paused: Meta stopped it, as customers complained. */
  state: z.enum(["none", "pending", "approved", "rejected", "paused"]),
  reason: z.string().nullable(),
})

const id = z.string().trim().min(1).max(40)
const key = z.string().trim().min(1).max(1000)

export const adminWhatsapp = {
  status: adminProcedure("settings:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Whether the shop is connected to WhatsApp and with which number. Connecting is done by the admin on the page /settings/whatsapp.",
      }),
    )
    .output(whatsappStatusSchema),
  connect: adminProcedure("settings:write")
    .input(z.object({ phoneId: id, accountId: id, token: key, appSecret: key }))
    .output(whatsappStatusSchema),
  /** The approval belongs to the text: the same parts elsewhere are approved too, changed ones are not. */
  submit: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Hand the blocks of a WhatsApp message to Meta for approval, which takes minutes up to a day; nothing is sent to customers. A campaign or automation on WhatsApp goes out only with approved blocks. Call it again with the same blocks to see how far the approval is.",
      }),
    )
    .input(z.object({ blocks: messageBlocksSchema }))
    .output(whatsappApprovalSchema),
  disconnect: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Forget the shop's WhatsApp number and its keys; campaigns and automations on WhatsApp stop going out.",
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
}
