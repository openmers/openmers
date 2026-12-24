import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Marketing e-mails that go out by themselves in the current sales channel, only to customers who
// agreed to marketing mail. Abandoned carts and back-in-stock alerts have their own settings.

const kindSchema = z.enum(["welcome", "first_order", "second_order", "win_back"])

export const automationSchema = z.object({
  /** welcome: said yes to marketing mail; first_order: placed it; second_order: still has only one
   * order; win_back: no order since. */
  kind: kindSchema,
  enabled: z.boolean(),
  /** Wait after that step. */
  delayHours: z.number().int(),
  subject: z.string(),
  body: z.string(),
  sentCount: z.number().int(),
})

export const adminAutomations = {
  list: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the automatic marketing e-mails (welcome, thanks for the first order, invitation to a second order, win back) with their text, wait and how many were sent.",
      }),
    )
    .output(z.object({ items: z.array(automationSchema) })),
  update: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Turn an automatic marketing e-mail on or off, or change its wait, subject or body (simple HTML). While on it mails customers by itself; only those whose turn comes after it was turned on.",
      }),
    )
    .input(
      z.object({
        kind: kindSchema,
        enabled: z.boolean().optional(),
        delayHours: z.number().int().min(0).max(8_760).optional(),
        subject: z.string().min(1).max(200).optional(),
        body: z.string().min(1).max(100_000).optional(),
      }),
    )
    .output(automationSchema),
  testSend: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "external",
        summary: "Send an automatic marketing e-mail to the signed-in admin only, to see it.",
      }),
    )
    .input(z.object({ kind: kindSchema }))
    .output(z.object({ status: z.enum(["sent", "failed"]), error: z.string().optional() })),
}
