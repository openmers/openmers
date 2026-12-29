import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

// Per-channel cart settings: when a cart counts as abandoned. Reminders go out by an automation.

export const cartReminderSettingsSchema = z.object({
  delayHours: z.number().int().min(1).max(168),
})

export const adminCartsReminderGet = adminProcedure("settings:read")
  .meta(agentTool({ risk: "read", summary: "Read the current channel's cart reminder settings." }))
  .input(z.object({}))
  .output(cartReminderSettingsSchema)

export const adminCartsReminderUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set after how many hours a cart counts as abandoned. To remind customers by themselves, create an automation from the template cart.",
    }),
  )
  .input(cartReminderSettingsSchema.partial())
  .output(cartReminderSettingsSchema)

/**
 * Read-only abandoned carts: active, non-empty, not in checkout, idle for the reminder delay
 * (whether or not reminders are on); most recently touched first. `total` is gross, in minor units.
 */
export const adminCartsAbandonedList = adminProcedure("customers:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List the current channel's abandoned carts (idle for the reminder delay) with their products, newest first.",
    }),
  )
  .input(cursorInputSchema)
  .output(
    pageSchema(
      z.object({
        cartId: z.string(),
        email: z.string().nullable(),
        itemCount: z.number().int(),
        total: z.number().int(),
        currency: z.string(),
        updatedAt: z.number().int(),
        reminderSentAt: z.number().int().nullable(),
        /** The owner allowed marketing e-mail and was not reminded in the last day. */
        canRemind: z.boolean(),
        lines: z.array(z.object({ name: z.string(), quantity: z.number().int() })),
      }),
    ),
  )

export const adminCartsRemind = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "E-mail the owner of one abandoned cart a reminder now; only when `canRemind` is true in the list.",
    }),
  )
  .input(z.object({ cartId: z.string().min(1).max(64) }))
  .output(z.object({ ok: z.literal(true) }))

export const adminCarts = {
  abandonedList: adminCartsAbandonedList,
  remind: adminCartsRemind,
  reminder: { get: adminCartsReminderGet, update: adminCartsReminderUpdate },
}
