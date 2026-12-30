import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// The Telegram bot the current sales channel writes marketing messages and the owner's new orders from; the shop owner makes it
// with @BotFather. Telegram charges nothing and approves no texts, but a bot writes only to people
// who started it.

export const telegramStatusSchema = z.object({
  /** off: not connected; on: messages go out; error: Telegram does not take the key, or does not answer. */
  state: z.enum(["off", "on", "error"]),
  /** Without the `@`. */
  username: z.string().nullable(),
  name: z.string().nullable(),
  /** Customers who get messages now. */
  subscribers: z.number().int(),
  /** Whose Telegram gets the new orders and the tests. */
  tester: z.string().nullable(),
  /** Whoever opens it in Telegram gets the new orders and the tests from then on. */
  testUrl: z.string().nullable(),
  /** What is wrong when the state is `error`. */
  problem: z.string().nullable(),
  /** Why the last message that did not arrive within a day failed. */
  failure: z.string().nullable(),
})

export const adminTelegram = {
  status: adminProcedure("settings:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Whether the shop is connected to Telegram, with which bot, whose Telegram gets the new orders, and how many customers get messages there. Connecting is done by the admin on the page /settings/telegram.",
      }),
    )
    .output(telegramStatusSchema),
  connect: adminProcedure("settings:write")
    .input(z.object({ token: z.string().trim().min(1).max(200) }))
    .output(telegramStatusSchema),
  disconnect: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Forget the shop's Telegram bot and its key; campaigns and automations on Telegram stop going out.",
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
}
