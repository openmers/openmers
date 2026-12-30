import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { TELEGRAM_FIELDS, TELEGRAM_TEMPLATE_MAX } from "../shared/telegramFields"

// The Telegram bot that writes the new orders of the current sales channel to its owner and team, who
// make it with @BotFather. Telegram charges nothing, but a bot writes only to people who started it.

const template = z
  .string()
  .trim()
  .max(TELEGRAM_TEMPLATE_MAX)
  .describe(
    `The message, one line per line; it may hold <b>, <i>, <u>, <s>, <code> and <a href="https://…">. Fields: ${TELEGRAM_FIELDS.map((name) => `{{${name}}}`).join(" ")}. A line whose fields are all empty is left out. An empty text brings the standard one back.`,
  )

export const telegramStatusSchema = z.object({
  /** off: not connected; on: messages go out; error: Telegram does not take the key, or does not answer. */
  state: z.enum(["off", "on", "error"]),
  /** Without the `@`. */
  username: z.string().nullable(),
  name: z.string().nullable(),
  /** The people and groups that get the new orders. */
  chats: z.array(
    z.object({ id: z.number().int(), name: z.string(), kind: z.enum(["person", "group"]) }),
  ),
  /** Whoever opens it in Telegram gets the new orders from then on. */
  joinUrl: z.string().nullable(),
  /** Asks for a group in Telegram and sends the new orders there from then on. */
  groupUrl: z.string().nullable(),
  template: z.string(),
  defaultTemplate: z.string(),
  /** Whether the message has buttons that ship, complete or cancel the order. */
  orderButtons: z.boolean(),
  /** What is wrong when the state is `error`. */
  problem: z.string().nullable(),
  /** Why the last message that did not arrive within a day failed. */
  failure: z.string().nullable(),
})

const ok = z.object({ ok: z.literal(true) })

export const adminTelegram = {
  status: adminProcedure("settings:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Whether the shop is connected to Telegram, with which bot, who gets the new orders there and what the message says. Connecting and adding people or groups is done by the admin on the page /settings/telegram.",
      }),
    )
    .output(telegramStatusSchema),
  connect: adminProcedure("settings:write")
    .input(z.object({ token: z.string().trim().min(1).max(200) }))
    .output(telegramStatusSchema),
  update: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Change what the Telegram message about a new order says, or whether it has buttons that ship, complete or cancel the order. With the buttons, everybody in the chosen chats can change orders.",
      }),
    )
    .input(z.object({ template: template.optional(), orderButtons: z.boolean().optional() }))
    .output(telegramStatusSchema),
  sendTest: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Send a made-up order on Telegram to everybody who gets the new ones, with the saved text or the one given.",
      }),
    )
    .input(z.object({ template: template.optional() }))
    .output(ok),
  removeChat: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Stop sending new orders to one person or group on Telegram, by its id in the status.",
      }),
    )
    .input(z.object({ id: z.number().int().positive() }))
    .output(ok),
  disconnect: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Forget the shop's Telegram bot and its key; new orders no longer come to anybody's Telegram. The people, groups and text are forgotten too.",
      }),
    )
    .output(ok),
}
