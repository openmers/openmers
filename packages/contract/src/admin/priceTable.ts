import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// A price list as a table: every variant with its price, clearing prices and the CSV import.

const publicIdSchema = z.string().min(1).max(64)
const origin = z.enum(["fixed", "rule", "none"])

/** `admin.prices.list`: every variant of the channel with its price in one list. */
export const adminPricesList = adminProcedure("prices:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List all variants with their price in one price list: typed in (fixed), from the list's rule, or none.",
    }),
  )
  .input(
    z.object({
      priceListPublicId: publicIdSchema,
      q: z.string().max(100).optional().describe("Part of a SKU or a product name."),
      show: origin.optional(),
      cursor: z.string().min(1).max(64).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
  )
  .output(
    z.object({
      items: z.array(
        z.object({
          variantPublicId: z.string(),
          productPublicId: z.string(),
          productName: z.string(),
          variantName: z.string(),
          sku: z.string(),
          thumbnailUrl: z.string().nullable(),
          origin,
          amount: z.number().int().nullable(),
          compareAtAmount: z.number().int().nullable(),
          mainAmount: z.number().int().nullable().describe("Price in the shop's main list."),
        }),
      ),
      nextCursor: z.string().nullable(),
    }),
  )

/** `admin.prices.clear`: a list with a rule prices the variants by it again. */
export const adminPricesClear = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Remove variants' prices, or only the one from a quantity, from a list; where the list follows another one, its rule prices them again.",
    }),
  )
  .input(
    z.object({
      priceListPublicId: publicIdSchema,
      variantPublicIds: z.array(publicIdSchema).min(1).max(100),
      minQty: z
        .number()
        .int()
        .min(1)
        .optional()
        .describe("Only the price from this quantity; without it, every price of the variant."),
    }),
  )
  .output(z.object({ cleared: z.number().int() }))

/** `admin.prices.importCsv`: columns sku, price and optionally compare_at, in major units. */
export const adminPricesImportCsv = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Set prices of one list from CSV (sku, price, compare_at); up to 200 rows a call.",
    }),
  )
  .input(z.object({ priceListPublicId: publicIdSchema, csv: z.string().min(1).max(200_000) }))
  .output(
    z.object({
      total: z.number().int(),
      applied: z.number().int(),
      unchanged: z.number().int(),
      errors: z.array(z.object({ line: z.number().int(), message: z.string() })),
    }),
  )

/** `admin.priceLists.rates`: `null` until the first rates came in. */
export const adminPriceListsRates = adminProcedure("prices:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "The central bank's newest exchange rates, as lira for one unit of each currency.",
    }),
  )
  .input(z.object({}))
  .output(z.object({ day: z.string(), lira: z.record(z.string(), z.number()) }).nullable())
