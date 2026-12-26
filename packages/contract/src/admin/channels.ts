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
  domains: {
    add: adminChannelDomainsAdd,
    remove: adminChannelDomainsRemove,
    setPrimary: adminChannelDomainsSetPrimary,
  },
}
