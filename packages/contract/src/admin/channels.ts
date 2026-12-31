import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Admin channel surface: list for the channel selector, settings edit and domain management.

const channelItemSchema = z.object({
  id: z.string(),
  code: z.string(),
  /** The shop's name as buyers see it. */
  statementName: z.string().nullable(),
  defaultCurrency: z.string(),
  currencies: z.array(z.string()),
  defaultLang: z.string(),
  isDefault: z.boolean(),
})

const channelIdSchema = z.string().min(1).max(64)
const currencySchema = z
  .string()
  .trim()
  .regex(/^[A-Z]{3}$/)
const langSchema = z.string().trim().min(2).max(10)
// Host only: lowercase letters, digits, dots and dashes; port and case are normalized server-side.
const domainSchema = z
  .string()
  .trim()
  .min(1)
  .max(253)
  .regex(/^[A-Za-z0-9.-]+(:\d+)?\.?$/)

const channelTypeSchema = z.enum(["b2c", "b2b", "hybrid"])

const channelDetailSchema = channelItemSchema.extend({
  /** Who buys here: shoppers, companies or both. */
  type: channelTypeSchema,
  syncPrices: z.boolean(),
  langs: z.array(z.string()),
  /** Added languages buyers do not see yet; texts can already be written in them. */
  unpublishedLangs: z.array(z.string()),
  timezone: z.string(),
  version: z.number().int(),
  domains: z.array(
    z.object({
      domain: z.string(),
      isPrimary: z.boolean(),
      secondaryMode: z.enum(["redirect", "serve"]).nullable(),
      defaultLang: z.string().nullable(),
    }),
  ),
})

/** `admin.channels.list`: every channel, ordered by creation; the default channel is flagged. */
export const adminChannelsList = adminProcedure("channels:read")
  .meta(agentTool({ risk: "read", summary: "List sales channels with currency and language." }))
  .output(z.array(channelItemSchema))

/** `admin.channels.get`: settings and domains of one channel, 404 if unknown. */
export const adminChannelsGet = adminProcedure("channels:read")
  .meta(agentTool({ risk: "read", summary: "Read one channel's settings and domains." }))
  .input(z.object({ id: channelIdSchema }))
  .output(channelDetailSchema)

/** Input of `admin.channels.update`; exported so clients validate forms with the same rules. */
export const channelUpdateInputSchema = z.object({
  id: channelIdSchema,
  version: z.number().int().min(0),
  statementName: z.string().trim().max(200).nullable().optional(),
  syncPrices: z.boolean().optional(),
  type: channelTypeSchema
    .optional()
    .describe(
      "Who buys here: b2c = shoppers, b2b = companies, hybrid = both. b2b and hybrid open the quick order page.",
    ),
  defaultCurrency: currencySchema,
  currencies: z.array(currencySchema).min(1).max(50),
  defaultLang: langSchema,
  langs: z.array(langSchema).min(1).max(50).describe("Languages buyers can choose."),
  unpublishedLangs: z
    .array(langSchema)
    .max(50)
    .optional()
    .describe(
      "Added but hidden from buyers while being translated; one also in langs is dropped here.",
    ),
  timezone: z.string().trim().min(1).max(64),
})

/** `admin.channels.update`: conditional on `version`; 409 `CONFLICT` on conflict. */
export const adminChannelsUpdate = adminProcedure("channels:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Update a channel's store name, buyers (shoppers, companies or both), default currency, timezone and languages: add, publish, hide or remove one.",
    }),
  )
  .input(channelUpdateInputSchema)
  .output(z.object({ ok: z.literal(true), id: z.string(), version: z.number().int() }))

const currencyItemSchema = z.object({
  kind: z.enum([
    "shipping",
    "payment",
    "promotion",
    "offer",
    "deliveryRule",
    "returns",
    "collection",
    "minOrder",
  ]),
  id: z.string(),
  name: z.string(),
  before: z.array(z.number().int()).describe("Minor units of the old currency."),
  after: z
    .array(z.number().int())
    .nullable()
    .describe("Minor units of the new one; null = no rate."),
  typed: z.boolean().describe("The new amounts had been typed in, so no rate is used."),
  shared: z.boolean().describe("Used by another channel too; stands in the way of the change."),
})

const rateSchema = z
  .number()
  .positive()
  .max(1_000_000)
  .optional()
  .describe("One unit of the old currency in the new one; unset = the daily rate.")

/** `admin.channels.previewCurrency`: what another default currency would change; writes nothing. */
export const adminChannelsPreviewCurrency = adminProcedure("channels:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Show what making another currency a channel's default would do: amounts before and after, products without a price in it, and what stands in the way.",
    }),
  )
  .input(z.object({ id: channelIdSchema, currency: currencySchema, rate: rateSchema }))
  .output(
    z.object({
      from: z.string(),
      to: z.string(),
      rate: z.number().nullable(),
      rateDay: z.string().nullable(),
      needsRate: z.boolean(),
      version: z.number().int(),
      priceList: z
        .object({ id: z.string(), name: z.string(), follows: z.boolean() })
        .nullable()
        .describe("Main price list in the new currency; null = one is made."),
      missing: z.object({
        count: z.number().int(),
        items: z.array(z.object({ productId: z.string(), name: z.string(), sku: z.string() })),
      }),
      items: z.array(currencyItemSchema),
      otherLists: z
        .array(z.string())
        .describe("Sale and agreed price lists that buyers in the new currency do not get."),
      removal: z
        .object({
          markets: z.array(z.string()),
          giftCards: z.number().int(),
          storeCredits: z.number().int(),
        })
        .describe("Markets that removing the old currency turns off, and what prevents it."),
    }),
  )

/** `admin.channels.changeCurrency`: conditional on `version`; 409 when it changed or something is in the way. */
export const adminChannelsChangeCurrency = adminProcedure("channels:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Make another currency a channel's default and convert its shipping fees, discounts and other amounts. Call channels_previewCurrency first and show the result; orders keep their currency.",
    }),
  )
  .input(
    z.object({
      id: channelIdSchema,
      version: z.number().int().min(0),
      currency: currencySchema,
      rate: rateSchema,
      fillPrices: z
        .boolean()
        .optional()
        .describe(
          "Give products without a price in the new currency their old one times the rate.",
        ),
      removeOld: z
        .boolean()
        .optional()
        .describe("Stop selling in the old currency; its markets are turned off."),
    }),
  )
  .output(z.object({ ok: z.literal(true), id: z.string(), version: z.number().int() }))

const domainInputSchema = z.object({ id: channelIdSchema, domain: domainSchema })
const okSchema = z.object({ ok: z.literal(true) })

/** `admin.channels.domains.add`: 409 `CONFLICT` if any channel already has the domain. */
export const adminChannelDomainsAdd = adminProcedure("channels:write")
  .meta(agentTool({ risk: "write", summary: "Add a domain to a channel." }))
  .input(domainInputSchema)
  .output(okSchema)

/**
 * `admin.channels.domains.remove`: 409 `DOMAIN_LOCKED` for the request's own host and for a primary
 * domain while it is still needed (other domains left, or the default channel's last one).
 */
export const adminChannelDomainsRemove = adminProcedure("channels:write")
  .meta(agentTool({ risk: "destructive", summary: "Remove a domain from a channel." }))
  .input(domainInputSchema)
  .output(okSchema)

/** `admin.channels.domains.setPrimary`: the old primary becomes a secondary that serves. */
export const adminChannelDomainsSetPrimary = adminProcedure("channels:write")
  .meta(
    agentTool({
      risk: "write",
      summary: "Make one of a channel's domains its primary address.",
    }),
  )
  .input(domainInputSchema)
  .output(okSchema)

export const adminChannels = {
  list: adminChannelsList,
  get: adminChannelsGet,
  update: adminChannelsUpdate,
  previewCurrency: adminChannelsPreviewCurrency,
  changeCurrency: adminChannelsChangeCurrency,
  domains: {
    add: adminChannelDomainsAdd,
    remove: adminChannelDomainsRemove,
    setPrimary: adminChannelDomainsSetPrimary,
  },
}
