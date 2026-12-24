import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin gift cards (462): create returns the plain code once; list never returns the code or its hash.

export const giftCardSchema = z.object({
  publicId: z.string(),
  amount: z.number().int(),
  currency: z.string(),
  note: z.string().nullable(),
  codeLast4: z.string(),
  status: z.enum(["active", "redeemed", "void"]),
  expiresAt: z.number().int().nullable(),
  redeemedAt: z.number().int().nullable(),
  redeemedByCustomerId: z.string().nullable(),
  createdAt: z.number().int(),
})

export const adminGiftCardsCreate = adminProcedure("customers:write")
  .meta(
    agentTool({
      name: "gift_cards_create",
      risk: "money",
      summary:
        "Create a fixed-amount gift card and return its plain code once; sendTo also e-mails it with an optional message.",
    }),
  )
  .input(
    z.object({
      amount: z.number().int().positive(),
      currency: z.string().trim().length(3).optional(),
      note: z.string().trim().max(200).optional(),
      expiresAt: z.number().int().nullable().optional(),
      /** Mails the code to this address. */
      sendTo: z
        .object({ email: z.email().max(254), message: z.string().trim().max(1000).optional() })
        .optional(),
    }),
  )
  .output(z.object({ code: z.string(), giftCard: giftCardSchema }))

export const adminGiftCardsList = adminProcedure("customers:read")
  .meta(
    agentTool({
      name: "gift_cards_list",
      risk: "read",
      summary:
        "List gift cards in the current channel with status and last four code digits; optionally filter by text in code_last4 or note.",
    }),
  )
  .input(z.object({ q: z.string().trim().max(100).optional() }))
  .output(z.object({ items: z.array(giftCardSchema) }))

export const adminGiftCardsUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      name: "gift_cards_update",
      risk: "write",
      summary: "Change the note or the expiry of an unused gift card; null clears it.",
    }),
  )
  .input(
    z.object({
      id: z.string().min(1).max(64),
      note: z.string().trim().max(200).nullable().optional(),
      expiresAt: z.number().int().nullable().optional(),
    }),
  )
  .output(z.object({ giftCard: giftCardSchema }))

export const adminGiftCardsVoid = adminProcedure("customers:write")
  .meta(
    agentTool({
      name: "gift_cards_void",
      risk: "destructive",
      summary: "Void an active gift card so it can no longer be redeemed.",
    }),
  )
  .input(z.object({ id: z.string().min(1).max(64) }))
  .output(z.object({ giftCard: giftCardSchema }))

export const adminGiftCards = {
  create: adminGiftCardsCreate,
  list: adminGiftCardsList,
  update: adminGiftCardsUpdate,
  void: adminGiftCardsVoid,
}
