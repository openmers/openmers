import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { bulkInput, bulkResults } from "../shared/bulk"
import { cursorInputSchema, pageSchema } from "../shared/pagination"

const publicIdSchema = z.string().min(1).max(64)
const count = z.number().int().min(0).max(1_000_000_000)

export const stockReasonSchema = z.enum([
  "correction",
  "count",
  "received",
  "returned",
  "damaged",
  "lost",
  "giveaway",
  "other",
])

/** Why the stock changed; kept in the variant's stock history. */
const origin = {
  reason: stockReasonSchema.optional(),
  note: z.string().trim().max(300).optional(),
}

export const adminStockLevelsGet = adminProcedure("stock:read")
  .meta(agentTool({ risk: "read", summary: "Read a variant's stock at each location." }))
  .input(z.object({ variantPublicId: publicIdSchema }))
  .output(
    z.array(
      z.object({
        location: z.string(),
        onHand: z.number().int(),
        reserved: z.number().int(),
        safety: z.number().int(),
        damaged: z.number().int(),
        quality: z.number().int(),
        bin: z.string().nullable(),
        incoming: z.number().int(),
        available: z.number().int(),
        version: z.number().int(),
      }),
    ),
  )

/**
 * Channel stock per tracked variant, summed over the channel's warehouses. `q` matches SKU, barcode or
 * product name; `lowOnly` keeps variants at or below the channel's low-stock threshold.
 */
export const adminStockLevelsList = adminProcedure("stock:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List channel stock per variant (search by SKU, barcode or product name; one warehouse with locationPublicId; lowOnly = at or below the low-stock threshold).",
    }),
  )
  .input(
    cursorInputSchema.extend({
      q: z.string().trim().max(100).optional(),
      lowOnly: z.boolean().optional(),
      locationPublicId: publicIdSchema.optional(),
    }),
  )
  .output(
    pageSchema(
      z.object({
        variantId: z.string(),
        sku: z.string(),
        productName: z.string(),
        variantName: z.string(),
        onHand: z.number().int(),
        reserved: z.number().int(),
        unavailable: z.number().int(),
        available: z.number().int(),
        bin: z.string().nullable(),
      }),
    ),
  )

/** Manual adjustment: signed delta; 400 if the result is negative. */
export const adminStockLevelsAdjust = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Adjust a variant's stock at one location by a signed delta.",
    }),
  )
  .input(
    z.object({
      variantPublicId: publicIdSchema,
      locationPublicId: publicIdSchema,
      delta: z
        .number()
        .int()
        .min(Number.MIN_SAFE_INTEGER)
        .max(Number.MAX_SAFE_INTEGER)
        .refine((n) => n !== 0, "difference cannot be zero"),
      ...origin,
    }),
  )
  .output(z.object({ ok: z.literal(true) }))

/** Moves units between two warehouses; 409 when the source has too few unreserved units. */
export const adminStockLevelsTransfer = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Move units of a variant from one stock location to another.",
    }),
  )
  .input(
    z.object({
      variantPublicId: publicIdSchema,
      fromLocationPublicId: publicIdSchema,
      toLocationPublicId: publicIdSchema,
      quantity: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
      ...origin,
    }),
  )
  .output(z.object({ ok: z.literal(true) }))

/**
 * Stock CSV import (`sku,location,on_hand`, at most 100 rows): absolute on-hand per row; bad rows
 * come back with their line and reason while the valid rows are still written.
 */
export const adminStockLevelsImportCsv = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set absolute on-hand stock from CSV text with columns sku,location,on_hand (up to 100 rows); per-line errors.",
    }),
  )
  .input(z.object({ csv: z.string().min(1).max(1_000_000) }))
  .output(
    z.object({
      total: z.number().int().nonnegative(),
      applied: z.number().int().nonnegative(),
      errors: z.array(z.object({ line: z.number().int().positive(), message: z.string() })),
    }),
  )

/** Sets the quantities given and leaves the others; `version` refuses a write over a newer one. */
export const adminStockLevelsSet = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set a variant's stock at one location: on hand, units held back from sale (damaged, quality control, safety buffer) and its shelf or bin name. Omitted fields stay as they are.",
    }),
  )
  .input(
    z
      .object({
        variantPublicId: publicIdSchema,
        locationPublicId: publicIdSchema,
        onHand: count.optional(),
        safety: count.optional(),
        damaged: count.optional(),
        quality: count.optional(),
        bin: z.string().trim().max(60).nullish(),
        version: z.number().int().min(0).optional(),
        ...origin,
      })
      .refine(
        (input) =>
          [input.onHand, input.safety, input.damaged, input.quality, input.bin].some(
            (value) => value !== undefined,
          ),
        "nothing to change",
      ),
  )
  .output(z.object({ ok: z.literal(true) }))

/**
 * Stock count of one warehouse: what was counted per variant. An entry whose on-hand quantity is no
 * longer `expected` (sold or received meanwhile) comes back as `CONFLICT` and is counted again.
 */
export const adminStockLevelsCount = adminProcedure("stock:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Record a stock count at one location: the counted on-hand quantity of up to 100 variants, with the quantity expected before counting; per-entry results.",
    }),
  )
  .input(
    bulkInput(
      z.object({ variantPublicId: publicIdSchema, counted: count, expected: count.optional() }),
    ).extend({ locationPublicId: publicIdSchema, note: origin.note }),
  )
  .output(bulkResults(z.object({ ok: z.literal(true) })))

/** Every change of a variant's stock, newest first: sales, returns, transfers, manual changes. */
export const adminStockLevelsHistory = adminProcedure("stock:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read a variant's stock history: what changed, when, why, by whom and for which order.",
    }),
  )
  .input(
    cursorInputSchema.extend({
      variantPublicId: publicIdSchema,
      locationPublicId: publicIdSchema.optional(),
    }),
  )
  .output(
    pageSchema(
      z.object({
        id: z.string(),
        at: z.number().int(),
        kind: z.enum([
          "adjustment",
          "reservation",
          "release",
          "sale",
          "return",
          "transfer",
          "erp_sync",
        ]),
        location: z.string(),
        onHand: z.number().int(),
        reserved: z.number().int(),
        unavailable: z.number().int(),
        reason: z.string().nullable(),
        note: z.string().nullable(),
        actorType: z.string().nullable(),
        actorName: z.string().nullable(),
        order: z.object({ publicId: z.string(), number: z.string() }).nullable(),
        stockOrder: z
          .object({
            publicId: z.string(),
            number: z.string(),
            kind: z.enum(["transfer", "purchase"]),
          })
          .nullable(),
      }),
    ),
  )
