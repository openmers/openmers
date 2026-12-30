import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// The Telegram bot that writes the new orders of the current sales channel to its owner, who makes it
// with @BotFather. Telegram charges nothing, but a bot writes only to people who started it.

export const telegramStatusSchema = z.object({
  /** off: not connected; on: messages go out; error: Telegram does not take the key, or does not answer. */
  state: z.enum(["off", "on", "error"]),
  /** Without the `@`. */
  username: z.string().nullable(),
  name: z.string().nullable(),
  /** Whose Telegram gets the new orders. */
  owner: z.string().nullable(),
  /** Whoever opens it in Telegram gets the new orders from then on. */
  joinUrl: z.string().nullable(),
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
          "Whether the shop is connected to Telegram, with which bot, and whose Telegram gets the new orders. Connecting and choosing who gets them is done by the admin on the page /settings/telegram.",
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
          "Forget the shop's Telegram bot and its key; new orders no longer come to the owner's Telegram.",
      }),
    )
    .output(z.object({ ok: z.literal(true) })),
}
