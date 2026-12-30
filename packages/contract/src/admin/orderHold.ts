import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const id = z.string().min(1).max(64)
const ok = z.object({ ok: z.literal(true) })

export const adminOrdersHold = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Put the shipping of an open order on hold with a reason; no shipment can be made until it is released. The customer is not told.",
    }),
  )
  .input(z.object({ id, reason: z.string().trim().min(1).max(500) }))
  .output(ok)

export const adminOrdersRelease = adminProcedure("orders:write")
  .meta(agentTool({ risk: "write", summary: "Release an order from hold so it can be shipped." }))
  .input(z.object({ id }))
  .output(ok)

/** A new link to the order's page as its customer sees it; whoever has it needs no sign-in. */
export const adminOrdersCustomerLink = adminProcedure("orders:write")
  .input(z.object({ id }))
  .output(z.object({ url: z.string() }))

export const adminOrdersResendMessage = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "external",
      summary:
        "Send a mail from the order's history to the customer again, with the order's present content; take messageId from the history entry's message.id where canResend is true.",
    }),
  )
  .input(z.object({ id, messageId: id }))
  .output(ok)

export const adminOrdersHistory = adminProcedure("orders:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read what happened to an order and who did it, newest first: state, items, shipments, payments, refunds, returns, tags, notes and the mails and SMS the customer got.",
    }),
  )
  .input(z.object({ id }))
  .output(
    z.object({
      items: z.array(
        z.object({
          id: z.string(),
          at: z.number().int(),
          kind: z.string(),
          /** `null` when the shop did it by itself. */
          by: z
            .object({
              type: z.enum(["admin", "customer", "app", "apiKey", "agent"]),
              name: z.string().nullable(),
            })
            .nullable(),
          amount: z.number().int().nullable(),
          text: z.string().nullable(),
          /** A mail, SMS or Telegram message to the customer; the address is masked. */
          message: z
            .object({
              id: z.string(),
              type: z.string(),
              channel: z.enum(["email", "sms", "telegram"]),
              recipient: z.string(),
              canResend: z.boolean(),
            })
            .optional(),
        }),
      ),
    }),
  )
