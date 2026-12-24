import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

const publicId = z.string().min(1).max(64)

/** `admin.promotions.codes`: one-time codes with the order that spent each. */
export const adminPromotionsCodes = adminProcedure("promotions:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List a promotion's one-time codes, how many there are and how many were used.",
    }),
  )
  .input(
    z.object({
      publicId,
      cursor: z.string().max(20).optional(),
      limit: z.number().int().min(1).max(500).optional(),
    }),
  )
  .output(
    z.object({
      items: z.array(
        z.object({
          code: z.string(),
          usedAt: z.number().int().nullable(),
          orderNumber: z.string().nullable(),
        }),
      ),
      total: z.number().int(),
      used: z.number().int(),
      nextCursor: z.string().nullable(),
    }),
  )

/** `admin.promotions.createCodes`: random codes that each work for one order. */
export const adminPromotionsCreateCodes = adminProcedure("promotions:write")
  .meta(
    agentTool({
      risk: "write",
      name: "promotions_create_codes",
      summary:
        "Make random one-time codes for a promotion, e.g. for a mailing; from then on it only applies with a code.",
    }),
  )
  .input(
    z.object({
      publicId,
      count: z.number().int().min(1).max(1000),
      prefix: z
        .string()
        .trim()
        .regex(/^[A-Za-z0-9-]{0,20}$/, "use letters, digits and dashes")
        .optional()
        .describe("Start of every code, e.g. VIP-"),
    }),
  )
  .output(z.object({ ok: z.literal(true), codes: z.array(z.string()) }))

/** `admin.promotions.deleteCodes`: unused codes stop working; the ones an order used stay. */
export const adminPromotionsDeleteCodes = adminProcedure("promotions:write")
  .meta(
    agentTool({
      risk: "destructive",
      name: "promotions_delete_codes",
      summary:
        "Delete one-time codes that no order used: the given codes, or every unused one when none is given.",
    }),
  )
  .input(
    z.object({
      publicId,
      codes: z.array(z.string().trim().min(1).max(64)).min(1).max(500).optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), deleted: z.number().int() }))
