import { addresses, customerChannels, customers, customerTags } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import {
  type AtomicStatement,
  guardedInsertStatement,
  inChunks,
  sqlStatement,
} from "../../../platform"
import { auditStatement } from "../../audit"
import { newPublicId } from "../../ids"
import { auditActorOf } from "../account/auditActor"
import { parseAddress } from "../addresses/schemas"
import { addressColumns } from "../addresses/statements"
import { createAdminCustomer } from "../admin/createCustomer"
import { consentStatements } from "../consents/recordConsent"
import { normalizeEmail } from "../email/normalizeEmail"
import { CUSTOMER_TAG_LIMIT } from "../tags/normalize"
import { type CustomerAdminCtx, CustomerError } from "../types"
import type { CustomerCsvEntry } from "./parseCustomerCsv"

export type CustomerImportResult =
  | { line: number; ok: true; status: "created" | "updated" | "unchanged"; publicId: string | null }
  | { line: number; ok: false; code: string; message: string }

type Known = {
  id: number
  publicId: string
  usable: boolean
  blank: { firstName: boolean; lastName: boolean; phone: boolean }
  tags: string[]
  hasAddress: boolean
  hasConsent: boolean
}
type Row = {
  entry: CustomerCsvEntry
  email: string
  address: ReturnType<typeof parseAddress> | null
}

/** Customers of this channel by normalized e-mail; `usable` is false outside it or the caller's policy. */
async function known(ctx: CustomerAdminCtx, channelId: number, emails: string[], scope?: SQL) {
  const rows = await inChunks(emails, async (chunk) => {
    const [found = []] = await ctx.platform.batch([
      sqlStatement(sql`SELECT ${customers.id} AS id, ${customers.publicId} AS public_id,
        ${customers.emailNormalized} AS email, ${customers.firstName} AS first_name,
        ${customers.lastName} AS last_name, ${customers.phone} AS phone,
        (${customers.state} <> 'anonymized' AND ${customers.mergedInto} IS NULL
          AND EXISTS (SELECT 1 FROM ${customerChannels} cc
            WHERE cc."customer_id" = ${customers.id} AND cc."channel_id" = ${channelId})
          AND ${scope ?? sql`1 = 1`}) AS usable,
        (SELECT json_group_array(t."tag") FROM ${customerTags} t
          WHERE t."customer_id" = ${customers.id}) AS tags,
        EXISTS (SELECT 1 FROM ${addresses} a WHERE a."customer_id" = ${customers.id}) AS has_address,
        EXISTS (SELECT 1 FROM "customer_consent_state" s WHERE s."customer_id" = ${customers.id}
          AND s."channel" = 'email' AND s."purpose" = 'marketing') AS has_consent
        FROM ${customers} WHERE ${customers.emailNormalized} IN (${sql.join(
          chunk.map((email) => sql`${email}`),
          sql`, `,
        )})`),
    ])
    return found
  })
  return new Map(
    rows.map((r): [string, Known] => [
      String(r.email),
      {
        id: Number(r.id),
        publicId: String(r.public_id),
        usable: Number(r.usable) === 1,
        blank: { firstName: !r.first_name, lastName: !r.last_name, phone: !r.phone },
        tags: JSON.parse(String(r.tags)) as string[],
        hasAddress: Number(r.has_address) === 1,
        hasConsent: Number(r.has_consent) === 1,
      },
    ]),
  )
}

/** What the row still adds to the customer: blanks are filled, nothing that is there changes. */
function additions({ entry, address }: Row, who: Known) {
  const room = CUSTOMER_TAG_LIMIT - who.tags.length
  return {
    firstName: who.blank.firstName ? entry.firstName : null,
    lastName: who.blank.lastName ? entry.lastName : null,
    phone: who.blank.phone ? entry.phone : null,
    tags: entry.tags.filter((tag) => !who.tags.includes(tag)).slice(0, Math.max(0, room)),
    address: who.hasAddress ? null : address,
    // an answer the customer gave, yes or no, always stays
    consent: entry.acceptsMarketing && !who.hasConsent,
  }
}
type Additions = ReturnType<typeof additions>
const isEmpty = (add: Additions) =>
  !(add.firstName || add.lastName || add.phone || add.address || add.consent) &&
  add.tags.length === 0

function statements(ctx: CustomerAdminCtx, who: Known, add: Additions): AtomicStatement[] {
  const { db } = ctx.platform
  const out: AtomicStatement[] = add.tags.map((tag) =>
    sqlStatement(sql`INSERT OR IGNORE INTO ${customerTags} ("customer_id", "tag")
      VALUES (${who.id}, ${tag})`),
  )
  let addressId: SQL = sql`"default_shipping_address_id"`
  if (add.address) {
    const publicId = newPublicId("adr_")
    out.push(
      guardedInsertStatement(
        addresses,
        {
          publicId,
          customerId: who.id,
          ...addressColumns(add.address),
          createdAt: ctx.now,
          updatedAt: ctx.now,
        },
        sql`1 = 1`,
      ),
    )
    addressId = sql`(SELECT "id" FROM ${addresses} WHERE "public_id" = ${publicId})`
  }
  if (add.consent) {
    const reason = "customer import"
    out.push(
      ...consentStatements(
        { db },
        { customerId: who.id, granted: true, source: "admin", reason },
        ctx.now,
      ),
    )
  }
  out.push(
    sqlStatement(sql`UPDATE ${customers} SET
      "first_name" = coalesce(nullif("first_name", ''), ${add.firstName}),
      "last_name" = coalesce(nullif("last_name", ''), ${add.lastName}),
      "phone" = coalesce(nullif("phone", ''), ${add.phone}),
      "default_shipping_address_id" = ${addressId},
      "version" = "version" + 1, "updated_at" = ${ctx.now} WHERE "id" = ${who.id}`),
  )
  return out
}

const reasonOf = (error: unknown): { code: string; message: string } => {
  if (error instanceof CustomerError) {
    return { code: error.code, message: error.message.slice(0, 500) }
  }
  throw error
}

/**
 * Customer rows from another system. A new e-mail becomes a customer without an account; a known one
 * keeps everything it has and only gets what was empty. Safe to run twice. `dryRun` writes nothing.
 */
export async function importCustomers(
  ctx: CustomerAdminCtx,
  input: { channelId: number; entries: readonly CustomerCsvEntry[]; dryRun: boolean; scope?: SQL },
): Promise<CustomerImportResult[]> {
  const { channelId, scope, dryRun } = input
  const results: CustomerImportResult[] = []
  const rows: Row[] = []
  for (const entry of input.entries) {
    try {
      const email = normalizeEmail(entry.email)
      if (rows.some((row) => row.email === email)) {
        throw new CustomerError("CONFLICT", "the same e-mail is on an earlier line")
      }
      rows.push({ entry, email, address: entry.address ? parseAddress(entry.address) : null })
    } catch (error) {
      results.push({ line: entry.line, ok: false, ...reasonOf(error) })
    }
  }
  const emails = rows.map((row) => row.email)
  const before = await known(ctx, channelId, emails, scope)
  const created = new Set<string>()
  for (const { entry, email } of rows) {
    if (before.has(email) || dryRun) continue
    try {
      const { firstName, lastName, phone } = entry
      const who = { email: entry.email, channelId, firstName, lastName, phone }
      await createAdminCustomer(ctx, who, scope)
      created.add(email)
    } catch (error) {
      results.push({ line: entry.line, ok: false, ...reasonOf(error) })
    }
  }
  const after = created.size > 0 ? await known(ctx, channelId, emails, scope) : before
  const writes: AtomicStatement[] = []
  let changed = 0
  for (const row of rows) {
    const { line } = row.entry
    if (results.some((result) => result.line === line)) continue
    const who = after.get(row.email)
    if (!who) {
      results.push({ line, ok: true, status: "created", publicId: null })
      continue
    }
    if (!who.usable) {
      const message = "a customer with this email already exists elsewhere"
      results.push({ line, ok: false, code: "CONFLICT", message })
      continue
    }
    const add = additions(row, who)
    const isNew = created.has(row.email)
    const status = isNew ? "created" : isEmpty(add) ? "unchanged" : "updated"
    if (!isEmpty(add)) {
      writes.push(...statements(ctx, who, add))
      changed += 1
    }
    results.push({ line, ok: true, status, publicId: who.publicId })
  }
  if (!dryRun && writes.length > 0) {
    writes.push(
      auditStatement(
        ctx.platform.db,
        {
          actor: auditActorOf(ctx.actor),
          action: "customers:import",
          entityType: "customer",
          entityPublicId: "import",
          channelId,
          after: { created: created.size, changed },
          requestId: ctx.requestId,
        },
        ctx.now,
      ),
    )
    await ctx.platform.atomic(writes)
  }
  return results.sort((a, b) => a.line - b.line)
}
