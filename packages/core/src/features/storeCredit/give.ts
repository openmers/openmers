import { storeCreditEntries } from "@openmers/db"
import { sql } from "drizzle-orm"
import {
  type AtomicStatement,
  affected,
  guardedInsertStatement,
  type Platform,
  sqlStatement,
} from "../../platform"
import { newPublicId, PUBLIC_ID_BODY_LENGTH, PUBLIC_ID_PREFIXES } from "../ids"
import { balanceAuditStatement } from "./balanceAudit"
import { resolveStoreCreditCustomer } from "./read"
import { StoreCreditError } from "./types"

const DAY = 86_400_000

export type GiveStoreCreditInput = {
  /** The shop's own app that gives it, and its own key for this gift: the same key gives once. */
  app: string
  key: string
  /** Customer public id. */
  customerId: string
  channelId: number
  currency: string
  /** Minor units, positive. */
  amount: number
  /** The most this app gives one customer within 24 hours. */
  dailyMax: number
  reason: string
  now: number
}

/** The entry's id comes from the app and its key, so a second try meets the first entry. */
async function entryId(app: string, key: string): Promise<string> {
  const text = new TextEncoder().encode(`${app}\n${key}`)
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", text))
  return newPublicId(PUBLIC_ID_PREFIXES.store_credit_entries, () =>
    hash.slice(0, PUBLIC_ID_BODY_LENGTH),
  )
}

/**
 * Store credit from an app, with its audit row, in one `atomic()`. Safe to repeat: the caller can try
 * again until it hears back. The daily limit is part of the write, so parallel gifts cannot pass it.
 */
export async function giveStoreCredit(
  platform: Pick<Platform, "atomic" | "batch">,
  input: GiveStoreCreditInput,
): Promise<void> {
  const { app, channelId, currency, amount, now } = input
  const customer = await resolveStoreCreditCustomer(platform, {
    customerPublicId: input.customerId,
    channelId,
  })
  if (customer.state === "anonymized") {
    throw new StoreCreditError("CONFLICT", "customer is anonymized")
  }
  const publicId = await entryId(app, input.key)
  const fits = sql`${amount} + coalesce((SELECT sum("amount") FROM "store_credit_entries"
    WHERE "customer_id" = ${customer.id} AND "currency" = ${currency} AND "app" = ${app}
      AND "created_at" > ${now - DAY}), 0) <= ${input.dailyMax}`
  const free = sql`NOT EXISTS (SELECT 1 FROM "store_credit_entries" WHERE "public_id" = ${publicId})`
  const guard = sql`${free} AND ${fits}`
  const statements: AtomicStatement[] = [
    // before the entry: both read the same state
    balanceAuditStatement(
      {
        actor: { type: "system" },
        action: "customers:credit.adjust",
        entityType: "customer",
        entityPublicId: customer.publicId,
        channelId,
        after: { entry: publicId, amount, reason: input.reason, app },
      },
      now,
      guard,
      { customerId: customer.id, currency, coming: amount },
    ),
    guardedInsertStatement(
      storeCreditEntries,
      {
        publicId,
        channelId,
        customerId: customer.id,
        amount,
        currency,
        reason: input.reason,
        app,
        createdAt: now,
      },
      guard,
    ),
  ]
  if (affected(await platform.atomic(statements), 1)) return
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "customer_id", "amount" FROM "store_credit_entries"
      WHERE "public_id" = ${publicId}`),
  ])
  if (!rows[0]) throw new StoreCreditError("CONFLICT", "the daily limit of this app is reached")
  if (Number(rows[0].customer_id) !== customer.id || Number(rows[0].amount) !== amount) {
    throw new StoreCreditError("CONFLICT", "this key was used for another gift")
  }
}
