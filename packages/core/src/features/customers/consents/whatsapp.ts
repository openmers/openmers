import { type whatsappConsentSources, whatsappConsents } from "@openmers/db"
import { and, desc, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, type Platform, sqlStatement } from "../../../platform"
import { CustomerError, type CustomersCtx } from "../types"

export type WhatsappConsentSource = (typeof whatsappConsentSources)[number]
export type WhatsappConsent = {
  granted: boolean
  phone: string
  source: WhatsappConsentSource
  createdAt: number
}

/** Checkout consent code (`shop.checkout.reserve` `consents[]`) that grants messages on WhatsApp. */
export const MARKETING_WHATSAPP_CONSENT = "marketing_whatsapp"

/** What the customer said last about marketing on WhatsApp; `null` when they were never asked. */
export async function whatsappConsent(
  p: Pick<Platform, "db">,
  customerId: number,
): Promise<WhatsappConsent | null> {
  const [row] = await p.db
    .select({
      granted: whatsappConsents.granted,
      phone: whatsappConsents.phone,
      source: whatsappConsents.source,
      createdAt: whatsappConsents.createdAt,
    })
    .from(whatsappConsents)
    .where(eq(whatsappConsents.customerId, customerId))
    .orderBy(desc(whatsappConsents.id))
    .limit(1)
  return row ?? null
}

export type RecordWhatsappInput = {
  customerId: number
  granted: boolean
  /** E.164, such as `+905551112233`. */
  phone: string
  source: WhatsappConsentSource
  reason?: string | null
  textVersion?: string | null
}

export function whatsappConsentStatement(
  db: Db,
  input: RecordWhatsappInput,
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
export async function recordWhatsappConsent(
  ctx: CustomersCtx,
  input: RecordWhatsappInput,
): Promise<boolean> {
  const current = await whatsappConsent(ctx.platform, input.customerId)
  if (!input.granted && !current?.granted) return false
  if (input.granted && current?.granted && current.phone === input.phone) return false
  await ctx.platform.atomic([whatsappConsentStatement(ctx.platform.db, input, ctx.now)])
  return true
}

/** On `customers`: their last word about WhatsApp was yes. */
export const agreedToWhatsapp = (): SQL =>
  sql`EXISTS (SELECT 1 FROM "whatsapp_consents" w WHERE w."customer_id" = "customers"."id"
    AND w."granted" = 1 AND w."id" = (SELECT max(l."id") FROM "whatsapp_consents" l
      WHERE l."customer_id" = "customers"."id"))`

/** On `customers`: the number that goes with their last word. Written out: in the columns of a select
 * a reference would lose its table and mean the row of this subquery. */
export const whatsappPhone = () =>
  sql<string | null>`(SELECT w."phone" FROM "whatsapp_consents" w
    WHERE w."customer_id" = "customers"."id" ORDER BY w."id" DESC LIMIT 1)`

/** Somebody answered STOP: whoever gave this number gets nothing more. Returns how many that were. */
export async function withdrawWhatsapp(ctx: CustomersCtx, phone: string): Promise<number> {
  const [changed = 0] = await ctx.platform.atomic([
    sqlStatement(sql`INSERT INTO "whatsapp_consents" ("customer_id", "phone", "granted", "source", "created_at")
      SELECT w."customer_id", w."phone", 0, 'reply', ${ctx.now} FROM "whatsapp_consents" w
      WHERE w."phone" = ${phone} AND w."granted" = 1
        AND w."id" = (SELECT max(l."id") FROM "whatsapp_consents" l WHERE l."customer_id" = w."customer_id")`),
  ])
  return changed
}

/** The log stays as evidence without the number. */
export const whatsappErasureStatement = (db: Db, customerId: number, erased: SQL) =>
  db
    .update(whatsappConsents)
    .set({ phone: "", granted: false, reason: null })
    .where(and(eq(whatsappConsents.customerId, customerId), erased))
    .toSQL()

/** Both logs become one in the order they were written, so the later word counts. */
export const whatsappMergeStatement = (
  db: Db,
  { keepId, mergeId }: { keepId: number; mergeId: number },
  ok: SQL,
) =>
  db
    .update(whatsappConsents)
    .set({ customerId: keepId })
    .where(and(eq(whatsappConsents.customerId, mergeId), ok))
    .toSQL()

export const exportWhatsappConsents = (db: Db, customerId: number, limit: number) =>
  db
    .select({
      phone: whatsappConsents.phone,
      granted: whatsappConsents.granted,
      source: whatsappConsents.source,
      createdAt: whatsappConsents.createdAt,
    })
    .from(whatsappConsents)
    .where(eq(whatsappConsents.customerId, customerId))
    .orderBy(desc(whatsappConsents.id))
    .limit(limit)
