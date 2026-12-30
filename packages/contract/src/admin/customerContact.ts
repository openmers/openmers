import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { whatsappNumber } from "../shared/messageBlocks"
import { shopAddressInput, shopAddressOutput } from "../shop/account"

// What the shop can correct on a customer: name, phone, e-mail, addresses and marketing consent.

const id = z.string().min(1).max(64)
/** From `contact`; a write with an older one is refused, so two edits never overwrite each other. */
const version = z.number().int().min(0)
const ok = z.literal(true)
const saved = z.object({ ok, version: z.number().int() })
const name = z.string().trim().max(100).optional()

export const adminCustomersContact = adminProcedure("customers:read_pii")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read one customer's name, phone, e-mail, address book and consent to marketing by e-mail, WhatsApp and Telegram, with the version that customers_update and the address tools need.",
    }),
  )
  .input(z.object({ id }))
  .output(
    z.object({
      version: z.number().int(),
      email: z.string(),
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
      phone: z.string().nullable(),
      hasAccount: z.boolean(),
      marketing: z
        .object({ granted: z.boolean(), source: z.string(), createdAt: z.number().int() })
        .nullable(),
      /** Marketing on WhatsApp, with the number they agreed with. */
      whatsapp: z
        .object({
          granted: z.boolean(),
          phone: z.string(),
          source: z.string(),
          createdAt: z.number().int(),
        })
        .nullable(),
      /** The shop has a WhatsApp number to write from. */
      writesWhatsapp: z.boolean(),
      /** Messages of the shop's bot on Telegram; null while the customer never started it. */
      telegram: z
        .object({ granted: z.boolean(), source: z.string(), createdAt: z.number().int() })
        .nullable(),
      addresses: z.array(shopAddressOutput),
    }),
  )

export const adminCustomersUpdate = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Correct a customer's name, phone or e-mail; a field left out stays, an empty one is cleared. The e-mail of a customer with an account cannot change. Get the version from customers_contact.",
    }),
  )
  .input(
    z.object({
      id,
      version,
      email: z.email().max(254).optional(),
      firstName: name,
      lastName: name,
      phone: z
        .string()
        .trim()
        .regex(/^(\+?[0-9 ()-]{7,20})?$/, "Enter a valid phone number.")
        .optional(),
    }),
  )
  .output(saved)

export const adminCustomersSaveAddress = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Add an address to a customer, or replace one when addressId is given (send the whole address), and make it the default for shipping or billing. Placed orders keep their own address. Get the version from customers_contact.",
    }),
  )
  .input(
    z.object({
      id,
      version,
      addressId: id.optional(),
      address: shopAddressInput,
      defaultShipping: z.boolean().optional(),
      defaultBilling: z.boolean().optional(),
    }),
  )
  .output(saved.extend({ addressId: z.string() }))

export const adminCustomersDeleteAddress = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "destructive",
      summary:
        "Delete an address from a customer's address book; placed orders keep their own address. Get the version from customers_contact.",
    }),
  )
  .input(z.object({ id, version, addressId: id }))
  .output(saved)

export const adminCustomersSetMarketing = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Record that a customer agreed to marketing e-mail, or took it back, outside the shop. Only when they really said so; reason (where and how) is kept as proof.",
    }),
  )
  .input(z.object({ id, granted: z.boolean(), reason: z.string().trim().min(3).max(300) }))
  .output(z.object({ ok, changed: z.boolean() }))

export const adminCustomersSetWhatsapp = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Record that a customer agreed to marketing on WhatsApp, or took it back, outside the shop. Only when they really said so; reason (where and how) is kept as proof. `phone` with its country code; without it the number of the customer.",
    }),
  )
  .input(
    z.object({
      id,
      granted: z.boolean(),
      phone: whatsappNumber.optional(),
      reason: z.string().trim().min(3).max(300),
    }),
  )
  .output(z.object({ ok, changed: z.boolean() }))

export const adminCustomersStopTelegram = adminProcedure("customers:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Stop the messages a customer gets on Telegram, when they asked for it outside of Telegram; reason (where and how) is kept as proof. Only the customer can turn them on, from their account in the shop.",
    }),
  )
  .input(z.object({ id, reason: z.string().trim().min(3).max(300) }))
  .output(z.object({ ok, changed: z.boolean() }))
