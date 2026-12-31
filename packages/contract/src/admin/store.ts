import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Store description, address, contact e-mail and logo of the request channel: shown on the storefront,
// printed on documents and in the e-mail layout.
// The logo is a public image already in the media library; empty values print nothing.

const storeAddress = z.string().trim().max(1000)
const contactEmail = z.union([z.literal(""), z.email().max(254)])
const line = z.string().trim().max(200)
const logoMediaId = z.string().trim().min(1).max(64).nullable()

/** Language code → what the shop sells, in a sentence or two. */
const description = z.record(z.string().max(35), z.string().trim().max(300))

export const storeSettingsSchema = z.object({
  description,
  address: storeAddress,
  /** Replies to shop e-mails go here; "" = back to the sender address. */
  contactEmail,
  /** Company behind the shop; "" = the store name stands in the legal texts. */
  legalName: line,
  phone: line,
  /** Tax and register numbers as the legal texts print them. */
  taxId: line,
  logoMediaId,
  /** Public URL of the logo; null when unset or no longer a usable library image. */
  logoUrl: z.string().nullable(),
})

export const adminStoreSettingsGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read the store description, address, contact e-mail, company name, phone, tax and register numbers and logo.",
    }),
  )
  .output(storeSettingsSchema)

export const adminStoreSettingsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set the store description per language (search engines show it; the whole set is replaced), the store address, the contact e-mail that customer replies go to, the company name, the phone, the tax and register numbers (empty clears them; the policies print them) and/or the logo (a public image id from the media library, null clears it).",
    }),
  )
  .input(
    z.object({
      description: description.optional(),
      address: storeAddress.optional(),
      contactEmail: contactEmail.optional(),
      legalName: line.optional(),
      phone: line.optional(),
      taxId: line.optional(),
      logoMediaId: logoMediaId.optional(),
    }),
  )
  .output(storeSettingsSchema)

const storeLockSchema = z.object({
  closed: z.boolean(),
  /** What a visitor reads instead of the shop; "" shows a plain sentence. */
  message: z.string(),
  hasPassword: z.boolean(),
})

export const adminStoreLockGet = adminProcedure("settings:read")
  .meta(agentTool({ risk: "read", summary: "Read whether the storefront is closed to visitors." }))
  .output(storeLockSchema)

export const adminStoreLockUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Close the storefront to visitors or open it. A closed shop shows the message; whoever types the password still gets in, and without one nobody does. An empty password removes it.",
    }),
  )
  .input(
    z.object({
      closed: z.boolean().optional(),
      message: z.string().trim().max(500).optional(),
      password: z.union([z.literal(""), z.string().min(4).max(100)]).optional(),
    }),
  )
  .output(storeLockSchema)

const addressSettings = z.object({ short: z.boolean() })

export const adminStoreAddressesGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Read whether products and collections have short addresses (/red-mug).",
    }),
  )
  .output(addressSettings)

export const adminStoreAddressesUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Choose the addresses of all products and collections: short (/red-mug) or with their section (/products/red-mug). It is live at once, and the other form leads to the chosen one with a 301. Search engines need weeks to follow, so change it once.",
    }),
  )
  .input(addressSettings)
  .output(addressSettings)

const shopTexts = z.object({
  items: z.array(
    z.object({
      kind: z.enum([
        "menu",
        "shipping",
        "pickup",
        "payment",
        "market",
        "product",
        "closed",
        "offer",
      ]),
      /** As the merchant wrote it. */
      text: z.string(),
      /** Language code → translation, only the ones written so far. */
      translations: z.record(z.string(), z.string()),
    }),
  ),
})

export const adminStoreTextsList = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "List the short shop texts that have no language of their own (menu labels, shipping and payment method names and notes, pickup places, market names, questions a product asks its buyer, the closed shop message) with their translations.",
    }),
  )
  .output(shopTexts)

export const adminStoreTextsSave = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Translate short shop texts into one of the shop's languages. `text` is the original as listed; an empty translation removes it. Renaming the original later needs a new translation.",
    }),
  )
  .input(
    z.object({
      lang: z.string().min(2).max(35),
      items: z
        .array(
          z.object({
            text: z.string().min(1).max(500),
            translation: z.string().trim().max(500),
          }),
        )
        .min(1)
        .max(500),
    }),
  )
  .output(shopTexts)

export const adminStore = {
  texts: { list: adminStoreTextsList, save: adminStoreTextsSave },
  addresses: { get: adminStoreAddressesGet, update: adminStoreAddressesUpdate },
  lock: { get: adminStoreLockGet, update: adminStoreLockUpdate },
  settings: { get: adminStoreSettingsGet, update: adminStoreSettingsUpdate },
}
