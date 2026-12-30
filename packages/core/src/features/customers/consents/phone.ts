import {
  type phoneConsentChannels,
  type whatsappConsentSources,
  whatsappConsents,
} from "@openmers/db"
import { and, desc, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, type Platform, sqlStatement } from "../../../platform"
import { CustomerError, type CustomersCtx } from "../types"

/** Ways that need a number: each has its own yes, kept in one log. */
export type PhoneChannel = (typeof phoneConsentChannels)[number]
export type PhoneConsentSource = (typeof whatsappConsentSources)[number]
export type PhoneConsent = {
  granted: boolean
  phone: string
  source: PhoneConsentSource
  createdAt: number
}

/** Checkout consent code (`shop.checkout.reserve` `consents[]`) that grants messages on WhatsApp. */
export const MARKETING_WHATSAPP_CONSENT = "marketing_whatsapp"
export const MARKETING_SMS_CONSENT = "marketing_sms"

/** What the customer said last about marketing on this way; `null` when they were never asked. */
export async function phoneConsent(
  p: Pick<Platform, "db">,
  customerId: number,
  channel: PhoneChannel,
): Promise<PhoneConsent | null> {
  const [row] = await p.db
    .select({
      granted: whatsappConsents.granted,
      phone: whatsappConsents.phone,
      source: whatsappConsents.source,
      createdAt: whatsappConsents.createdAt,
    })
    .from(whatsappConsents)
    .where(and(eq(whatsappConsents.customerId, customerId), eq(whatsappConsents.channel, channel)))
    .orderBy(desc(whatsappConsents.id))
    .limit(1)
  return row ?? null
}

export type RecordPhoneInput = {
  channel: PhoneChannel
  customerId: number
  granted: boolean
  /** E.164, such as `+905551112233`. */
  phone: string
  source: PhoneConsentSource
  reason?: string | null
  textVersion?: string | null
}

export function phoneConsentStatement(
  db: Db,
  input: RecordPhoneInput,
  now: number,
): AtomicStatement {
  if (input.granted && !/^\+\d{8,15}$/.test(input.phone))
    throw new CustomerError("INVALID_INPUT", "enter a phone number with its country code")
  return db
    .insert(whatsappConsents)
    .values({ ...input, createdAt: now })
    .toSQL()
}

/** Writes down what a customer said; nothing is added when they had said the same before. */
export async function recordPhoneConsent(
  ctx: CustomersCtx,
  input: RecordPhoneInput,
): Promise<boolean> {
  const current = await phoneConsent(ctx.platform, input.customerId, input.channel)
  if (!input.granted && !current?.granted) return false
  if (input.granted && current?.granted && current.phone === input.phone) return false
  await ctx.platform.atomic([phoneConsentStatement(ctx.platform.db, input, ctx.now)])
  return true
}

/** On `customers`: their last word about this way was yes. */
export const agreedByPhone = (channel: PhoneChannel): SQL =>
  sql`EXISTS (SELECT 1 FROM "whatsapp_consents" w WHERE w."customer_id" = "customers"."id"
    AND w."granted" = 1 AND w."id" = (SELECT max(l."id") FROM "whatsapp_consents" l
      WHERE l."customer_id" = "customers"."id" AND l."channel" = ${channel}))`

/** On `customers`: the number that goes with their last word. Written out: in the columns of a select
 * a reference would lose its table and mean the row of this subquery. */
export const consentPhone = (channel: PhoneChannel) =>
  sql<string | null>`(SELECT w."phone" FROM "whatsapp_consents" w
    WHERE w."customer_id" = "customers"."id" AND w."channel" = ${channel} ORDER BY w."id" DESC LIMIT 1)`

/** Somebody answered STOP: whoever gave this number gets nothing more. Returns how many that were. */
export async function withdrawWhatsapp(ctx: CustomersCtx, phone: string): Promise<number> {
  const [changed = 0] = await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "whatsapp_consents" ("customer_id", "phone", "granted", "source", "created_at")
      SELECT w."customer_id", w."phone", 0, 'reply', ${ctx.now} FROM "whatsapp_consents" w
      WHERE w."phone" = ${phone} AND w."granted" = 1 AND w."channel" = 'whatsapp'
        AND w."id" = (SELECT max(l."id") FROM "whatsapp_consents" l
          WHERE l."customer_id" = w."customer_id" AND l."channel" = 'whatsapp')`),
  ])
  return changed
}

/** The link at the end of a text message was used. */
export async function withdrawSms(ctx: CustomersCtx, customerPublicId: string): Promise<void> {
  await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "whatsapp_consents" ("customer_id", "channel", "phone", "granted", "source", "created_at")
      SELECT w."customer_id", 'sms', w."phone", 0, 'unsubscribe', ${ctx.now} FROM "whatsapp_consents" w
      WHERE w."channel" = 'sms' AND w."granted" = 1
        AND w."customer_id" = (SELECT "id" FROM "customers" WHERE "public_id" = ${customerPublicId})
        AND w."id" = (SELECT max(l."id") FROM "whatsapp_consents" l
          WHERE l."customer_id" = w."customer_id" AND l."channel" = 'sms')`),
  ])
}

/** The log stays as evidence without the number. */
export const phoneErasureStatement = (db: Db, customerId: number, erased: SQL) =>
  db
    .update(whatsappConsents)
    .set({ phone: "", granted: false, reason: null })
    .where(and(eq(whatsappConsents.customerId, customerId), erased))
    .toSQL()

/** Both logs become one in the order they were written, so the later word counts. */
export const phoneMergeStatement = (
  db: Db,
  { keepId, mergeId }: { keepId: number; mergeId: number },
  ok: SQL,
) =>
  db
    .update(whatsappConsents)
    .set({ customerId: keepId })
    .where(and(eq(whatsappConsents.customerId, mergeId), ok))
    .toSQL()

export const exportPhoneConsents = (db: Db, customerId: number, limit: number) =>
  db
    .select({
      channel: whatsappConsents.channel,
      phone: whatsappConsents.phone,
      granted: whatsappConsents.granted,
      source: whatsappConsents.source,
      createdAt: whatsappConsents.createdAt,
    })
    .from(whatsappConsents)
    .where(eq(whatsappConsents.customerId, customerId))
    .orderBy(desc(whatsappConsents.id))
    .limit(limit)
