import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Per-channel markets: a named bundle of currency and language.

const marketId = z.string().trim().min(1).max(64)
const marketName = z.string().trim().min(1).max(100)
const marketCurrency = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/)
const marketLang = z.string().trim().min(2).max(10)

const marketItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  currency: z.string(),
  lang: z.string(),
  enabled: z.boolean(),
  position: z.number().int(),
  pricedVariantCount: z.number().int(),
})

export const marketCreateInputSchema = z.object({
  name: marketName,
  currency: marketCurrency,
  lang: marketLang,
  enabled: z.boolean().optional(),
  position: z.number().int().min(0).max(9999).optional(),
})

export const marketUpdateInputSchema = z.object({
  id: marketId,
  patch: z.object({
    name: marketName.optional(),
    currency: marketCurrency.optional(),
    lang: marketLang.optional(),
    enabled: z.boolean().optional(),
    position: z.number().int().min(0).max(9999).optional(),
  }),
})

/** `admin.markets.list`: markets of the current channel ordered by position. */
export const adminMarketsList = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "List markets (currency and language bundles) of the channel.",
    }),
  )
  .output(z.array(marketItemSchema))

/** `admin.markets.create`: currency and lang must be supported by the channel; name unique. */
export const adminMarketsCreate = adminProcedure("settings:write")
  .meta(agentTool({ risk: "write", summary: "Create a market with currency and language." }))
  .input(marketCreateInputSchema)
  .output(z.object({ ok: z.literal(true), item: marketItemSchema }))

/** `admin.markets.update`: partial update; 404 if unknown, 409 on duplicate name. */
export const adminMarketsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Update a market's name, currency, language or enabled state.",
    }),
  )
  .input(marketUpdateInputSchema)
  .output(z.object({ ok: z.literal(true), item: marketItemSchema }))

const missingGroupSchema = z.object({
  count: z.number().int(),
  items: z.array(z.object({ publicId: z.string(), name: z.string() })),
})

const missingTranslationsReportSchema = z.object({
  marketId: z.string(),
  lang: z.string(),
  products: missingGroupSchema,
  collections: missingGroupSchema,
  pages: missingGroupSchema,
})

export const marketMissingTranslationsInputSchema = z.object({
  publicId: marketId,
})

/** `admin.markets.missingTranslations`: missing translations for one market's language. */
export const adminMarketsMissingTranslations = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Report products, collections and pages missing translations for a market's language.",
    }),
  )
  .input(marketMissingTranslationsInputSchema)
  .output(missingTranslationsReportSchema)

/** `admin.markets.delete`: remove a market of the current channel. */
export const adminMarketsDelete = adminProcedure("settings:write")
  .meta(agentTool({ risk: "destructive", summary: "Delete a market." }))
  .input(z.object({ id: marketId }))
  .output(z.object({ ok: z.literal(true), id: z.string() }))

export const adminMarkets = {
  list: adminMarketsList,
  create: adminMarketsCreate,
  update: adminMarketsUpdate,
  delete: adminMarketsDelete,
  missingTranslations: adminMarketsMissingTranslations,
}
