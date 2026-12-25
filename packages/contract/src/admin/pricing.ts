import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { bulkInput, bulkResults } from "../shared/bulk"
import {
  adminPriceListsRates,
  adminPricesClear,
  adminPricesImportCsv,
  adminPricesList,
} from "./priceTable"

// Admin pricing surface (roadmap 16): list CRUD + reading/writing variant prices.
// Money is an integer in minor units; the currency comes from the list, not from the client per entry.

const publicIdSchema = z.string().min(1).max(64)
const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
const timestamp = z.number().int().min(0).nullish()
const listType = z.enum(["base", "sale", "contract"])

const followSchema = z.object({
  sourcePublicId: z.string().min(1).max(64).describe("The list whose prices are taken."),
  rate: z
    .number()
    .positive()
    .max(1_000_000)
    .describe("One unit of the source currency in this list's currency; 1 within one currency."),
  percent: z.number().min(-99).max(1000).describe("Added to (or, negative, taken off) the price."),
  ending: z
    .number()
    .int()
    .min(0)
    .max(99)
    .nullable()
    .describe("Last two digits of every price, e.g. 99 for x.99; null = no rounding."),
  compareAt: z
    .boolean()
    .optional()
    .describe("false = without the price before the discount; default true."),
  autoRate: z
    .boolean()
    .optional()
    .describe("true = the central bank's rate, updated every working day; `rate` is then ignored."),
})

const priceListSchema = z.object({
  publicId: z.string(),
  name: z.string(),
  currency: z.string(),
  type: listType,
  priority: z.number().int(),
  startsAt: z.number().int().nullable(),
  endsAt: z.number().int().nullable(),
  includesTax: z.boolean(),
  status: z.enum(["active", "expired"]),
  createdAt: z.number().int(),
  updatedAt: z.number().int(),
  customerGroups: z.array(z.object({ id: z.string(), name: z.string() })),
  /** The shop's own prices. */
  isDefault: z.boolean().optional(),
  /** Set while the list takes its prices from another one. */
  follow: followSchema.nullable().optional(),
})

/** Commerce groups a `contract` list is for; their members buy at its prices. */
const customerGroupIds = z.array(publicIdSchema).max(50).optional()

const patchSchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  priority: z.number().int().optional(),
  startsAt: timestamp,
  endsAt: timestamp,
  includesTax: z.boolean().optional(),
  customerGroupIds,
})

const okResult = z.object({ ok: z.literal(true), publicId: z.string() })

/** `admin.priceLists.list`: lists of `ctx.channel`. */
export const adminPriceListsList = adminProcedure("prices:read")
  .meta(agentTool({ risk: "read", summary: "List the channel's price lists." }))
  .input(z.object({}))
  .output(z.array(priceListSchema))

export const adminPriceListsCreate = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Create a price list; `customerGroupIds` gives a contract list to commerce groups.",
    }),
  )
  .input(
    z.object({
      name: z.string().trim().min(1).max(200),
      currency: z.string().regex(/^[A-Z]{3}$/),
      type: listType,
      priority: z.number().int().optional(),
      startsAt: timestamp,
      endsAt: timestamp,
      includesTax: z.boolean(),
      customerGroupIds,
    }),
  )
  .output(okResult)

/** `currency` and `type` are immutable. */
export const adminPriceListsUpdate = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Update a price list's name, priority, dates or customer groups.",
    }),
  )
  .input(z.object({ publicId: publicIdSchema, patch: patchSchema }))
  .output(okResult)

/** `admin.priceLists.follow`: prices typed into the list by hand win over the rule. */
export const adminPriceListsFollow = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Make a price list take its prices from another list with a rate, a percentage and a price ending, now and after every change; null stops it.",
    }),
  )
  .input(
    z.object({
      publicId: publicIdSchema,
      follow: followSchema.nullable(),
      overwrite: z.boolean().optional().describe("Also replace prices typed in by hand."),
    }),
  )
  .output(okResult)

/** `admin.priceLists.duplicate`: copies settings, targets and prices; a `base` list is refused (409). */
export const adminPriceListsDuplicate = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Copy a sale or contract price list with all its prices as a new list.",
    }),
  )
  .input(z.object({ publicId: publicIdSchema }))
  .output(okResult)

/** A `base` list cannot be deleted (409). */
export const adminPriceListsDelete = adminProcedure("prices:write")
  .meta(
    agentTool({ risk: "destructive", summary: "Delete a price list that is not the base list." }),
  )
  .input(z.object({ publicId: publicIdSchema }))
  .output(okResult)

const priceRowSchema = z.object({
  priceList: z.string(),
  type: listType,
  priority: z.number().int(),
  startsAt: z.number().int().nullable(),
  endsAt: z.number().int().nullable(),
  status: z.enum(["active", "expired"]),
  variant: z.string(),
  minQty: z.number().int(),
  amount: z.number().int(),
  compareAtAmount: z.number().int().nullable(),
  currency: z.string(),
  derived: z.boolean().optional().describe("true = from the list's rule, not typed in."),
})

/** `admin.prices.get`: price rows of the variant(s); without a list, all of the channel's lists. */
export const adminPricesGet = adminProcedure("prices:read")
  .meta(agentTool({ risk: "read", summary: "Read variant price rows across price lists." }))
  .input(
    z.object({
      variantPublicIds: z.array(publicIdSchema).min(1).max(100),
      priceListPublicIds: z.array(publicIdSchema).min(1).max(50).optional(),
    }),
  )
  .output(z.array(priceRowSchema))

/** `admin.prices.set` (`prices.setMany`): upsert, per-entry result, idempotent. */
export const adminPricesSet = adminProcedure("prices:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary: "Set up to 500 variant prices in one list; per-entry results.",
    }),
  )
  .input(
    z.object({
      priceListPublicId: publicIdSchema,
      ...bulkInput(
        z.object({
          variantPublicId: publicIdSchema,
          minQty: z.number().int().min(1).optional(),
          amount: money,
          compareAtAmount: money.nullish(),
        }),
        // All entries are one write, so more fit than in a loop over records.
        500,
      ).shape,
    }),
  )
  .output(bulkResults(z.object({ variantPublicId: z.string(), minQty: z.number().int() })))

export const adminPriceLists = {
  list: adminPriceListsList,
  rates: adminPriceListsRates,
  create: adminPriceListsCreate,
  update: adminPriceListsUpdate,
  duplicate: adminPriceListsDuplicate,
  follow: adminPriceListsFollow,
  delete: adminPriceListsDelete,
}

/** `admin.prices.noPrice`: active channel variants with no row in the default price list. */
export const adminPricesNoPrice = adminProcedure("prices:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List variants with no price in the default price list.",
    }),
  )
  .input(
    z.object({
      cursor: z.string().min(1).max(64).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
  )
  .output(
    z.object({
      items: z.array(
        z.object({
          variantPublicId: z.string(),
          sku: z.string(),
          productPublicId: z.string(),
        }),
      ),
      nextCursor: z.string().nullable(),
    }),
  )

export const adminPrices = {
  get: adminPricesGet,
  list: adminPricesList,
  noPrice: adminPricesNoPrice,
  set: adminPricesSet,
  clear: adminPricesClear,
  importCsv: adminPricesImportCsv,
}
