import { customerChannels, customers } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { type AccountAddress, listAccountAddresses } from "../account/getAccount"
import { type CurrentConsent, customerConsent } from "../consents/recordConsent"
import { type TelegramConsent, telegramConsent } from "../consents/telegram"
import { type WhatsappConsent, whatsappConsent } from "../consents/whatsapp"
import { CustomerError } from "../types"

export type CustomerRef = { customerPublicId: string; channelId: number }

/** The customer behind an admin edit, seen through the request channel. */
async function find(p: Pick<Platform, "db">, ref: CustomerRef) {
  const [row] = await p.db
    .select({
      id: customers.id,
      version: customers.version,
      state: customers.state,
      mergedInto: customers.mergedInto,
      userId: customers.userId,
      email: customers.email,
      firstName: customers.firstName,
      lastName: customers.lastName,
      phone: customers.phone,
    })
    .from(customers)
    .where(
      and(
        eq(customers.publicId, ref.customerPublicId),
        sql`EXISTS (SELECT 1 FROM ${customerChannels}
          WHERE ${customerChannels.customerId} = ${customers.id}
            AND ${customerChannels.channelId} = ${ref.channelId})`,
      ),
    )
    .limit(1)
  if (!row) throw new CustomerError("NOT_FOUND", "customer not found")
  return row
}

/** An erased or merged record is closed: nothing may be written to it again. */
export async function editableCustomer(p: Pick<Platform, "db">, ref: CustomerRef) {
  const row = await find(p, ref)
  if (row.state === "anonymized") {
    throw new CustomerError("CUSTOMER_ANONYMIZED", "an erased customer cannot be changed")
  }
  if (row.mergedInto !== null) {
    throw new CustomerError("CUSTOMER_MERGED", "a merged customer cannot be changed")
  }
  return row
}

export type CustomerContact = {
  version: number
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | null
  /** Signs in with this e-mail, so only the customer can change it. */
  hasAccount: boolean
  /** Latest answer about marketing e-mail; `null` when it was never asked. */
  marketing: CurrentConsent | null
  /** The same about marketing on WhatsApp, with the number they gave. */
  whatsapp: WhatsappConsent | null
  /** The same about the shop's bot on Telegram; `null` when they never started it. */
  telegram: TelegramConsent | null
  addresses: AccountAddress[]
}

/** Everything the admin can correct on a customer, with the version each write must send. */
export async function getCustomerContact(
  p: Pick<Platform, "db">,
  ref: CustomerRef,
): Promise<CustomerContact> {
  const row = await find(p, ref)
  const [marketing, whatsapp, bot, book] = await Promise.all([
    customerConsent(p, row.id),
    whatsappConsent(p, row.id),
    telegramConsent(p, ref.channelId, row.id),
    listAccountAddresses(p, row.id),
  ])
  return {
    version: book?.version ?? row.version,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    phone: row.phone,
    hasAccount: row.userId !== null,
    marketing,
    whatsapp,
    telegram: bot && { granted: bot.granted, source: bot.source, createdAt: bot.createdAt },
    addresses: book?.items ?? [],
  }
}
