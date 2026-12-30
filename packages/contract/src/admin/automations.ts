import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { messageBlocksSchema, messageChannelSchema, whatsappNumber } from "../shared/messageBlocks"

// Marketing messages that go out by themselves in the current sales channel after something a customer
// did, only to customers who agreed to marketing. Back-in-stock alerts have their own settings.

export const automationTriggerSchema = z.enum([
  "subscribed",
  "order_placed",
  "cart_abandoned",
  "checkout_abandoned",
  "product_viewed",
  "group_joined",
  "birthday",
])

const messageFields = {
  channel: messageChannelSchema,
  /** Off: skipped, the ones after it still go. */
  active: z.boolean(),
  /** Counted from the message before it; for the first one from what started it. */
  waitHours: z.number().int().min(0).max(8_760),
  /** Only when the order that started it was the customer's first (1), second (2) …; null for any. */
  orderNumber: z.number().int().min(1).max(1_000).nullable(),
  /** Only while the customer has not ordered since it started. */
  unlessOrdered: z.boolean(),
  /** Not shown on WhatsApp and Telegram. */
  subject: z.string().max(200),
  /** Shown after the subject in the list of a mail program. */
  previewText: z.string().max(200),
  blocks: messageBlocksSchema,
}

const messageInputSchema = z.object({
  /** Id of a message that is already there; without one it is new. */
  id: z.string().max(64).optional(),
  ...messageFields,
})

export const automationFiguresSchema = z.object({
  sent: z.number().int(),
  /** Visitors who came through its links. */
  clicks: z.number().int(),
  orders: z.number().int(),
  sales: z.array(z.object({ currency: z.string(), amount: z.number().int() })),
})

export const automationSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** subscribed: said yes to marketing; order_placed: placed and paid an order; cart_abandoned and
   * checkout_abandoned: left it; product_viewed: looked, did not add; group_joined; birthday. */
  trigger: automationTriggerSchema,
  /** The customer group of `group_joined`; `name` null: deleted since. */
  group: z.object({ id: z.string(), name: z.string().nullable() }).nullable(),
  enabled: z.boolean(),
  messages: z.array(
    z.object({ id: z.string(), ...messageFields, figures: automationFiguresSchema }),
  ),
  figures: automationFiguresSchema,
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
})

export const automationTemplateSchema = z.object({
  key: z.string(),
  category: z.enum(["recover", "welcome", "purchase", "appreciation"]),
  name: z.string(),
  about: z.string(),
  trigger: automationTriggerSchema,
  messages: z.array(z.object(messageFields)),
})

const refSchema = z.object({ id: z.string().min(1).max(64) })
/** The figures count this many days back; 30 without it. */
const days = z.number().int().min(1).max(365).optional()
const name = z.string().trim().min(1).max(120)
const group = z.string().min(1).max(64).nullable().optional()
const messages = z.array(messageInputSchema).min(1).max(10)

export const adminAutomations = {
  list: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "List the shop's marketing automations with their messages and what they brought: sent, clicks, orders, sales.",
      }),
    )
    .input(z.object({ days }))
    .output(z.object({ items: z.array(automationSchema) })),
  get: adminProcedure("customers:read")
    .meta(
      agentTool({ risk: "read", summary: "Read one automation with its messages and figures." }),
    )
    .input(refSchema.extend({ days }))
    .output(automationSchema),
  templates: adminProcedure("customers:read")
    .meta(
      agentTool({
        risk: "read",
        summary:
          "Ready automations to start from: abandoned cart, checkout and product, welcome, thank-you, second order, win back, best customers, birthday. Use the `key` in automations_create.",
      }),
    )
    .input(z.object({ lang: z.string().max(35).optional() }))
    .output(z.object({ items: z.array(automationTemplateSchema) })),
  create: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "write",
        summary:
          "Create an automation, turned off. Give the `template` it starts from, or `name`, `trigger` and `messages`. Each message is built from blocks and waits `waitHours` after the one before it. A template with a discount needs the code of a promotion before it can be turned on.",
      }),
    )
    .input(
      z.object({
        template: z.string().max(40).optional(),
        name: name.optional(),
        trigger: automationTriggerSchema.optional(),
        group,
        messages: messages.optional(),
      }),
    )
    .output(automationSchema),
  update: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Rename an automation, turn it on or off, or replace its messages (send all of them, each known one with its `id`; one left out is deleted). While on it writes to customers by itself, only to those whose turn comes after it was turned on.",
      }),
    )
    .input(
      refSchema.extend({
        name: name.optional(),
        enabled: z.boolean().optional(),
        group,
        messages: messages.optional(),
      }),
    )
    .output(automationSchema),
  duplicate: adminProcedure("customers:write")
    .meta(agentTool({ risk: "write", summary: "Copy an automation; the copy is turned off." }))
    .input(refSchema)
    .output(automationSchema),
  delete: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary: "Delete an automation, its messages and figures.",
      }),
    )
    .input(refSchema)
    .output(z.object({ ok: z.literal(true) })),
  testSend: adminProcedure("customers:write")
    .meta(
      agentTool({
        risk: "external",
        summary:
          "Send one saved message of an automation to the signed-in admin only, to see it; one on WhatsApp goes to `phone`, a number the admin named as their own, and one on Telegram to the tester chosen under Settings → Telegram.",
      }),
    )
    .input(
      refSchema.extend({ message: z.string().min(1).max(64), phone: whatsappNumber.optional() }),
    )
    .output(z.object({ status: z.enum(["sent", "failed"]), error: z.string().optional() })),
}
