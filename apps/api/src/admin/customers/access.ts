import { RpcError } from "@openmers/contract"
import { type CompiledScope, inChunks, normalizeTag, withScope } from "@openmers/core"
import { customerChannels, customers, customerTags } from "@openmers/db"
import { and, eq, inArray, sql } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { adminScope, channelPermission, type Procedure, recordDenial } from "../accessScope"

type Context = Pick<ApiContext, "admin" | "apiKey" | "platform">

const SHARED_MESSAGE = "customer also belongs to channels you cannot manage"

/** The admin's `customers` record policy (allow-all without one). */
export const customerScope = (context: Context) => adminScope(context, "customers")

/** Whether the policy lets the customer through; an unknown customer is left to the core call. */
async function inScope(context: Context, scope: CompiledScope, id: string): Promise<boolean> {
  if (scope.kind === "allowAll") return true
  const rows = await context.platform.db
    .select({ id: customers.id })
    .from(customers)
    .where(withScope(scope, { table: customers, where: eq(customers.publicId, id) }).where)
  return rows.length > 0
}

/**
 * `null` when the admin may act on the customer. Outside the record policy is `NOT_FOUND`; a write
 * also needs the permission in every channel the customer is linked to, since a customer shared by
 * several channels is one record (`FORBIDDEN` otherwise). Reads stay request-channel visible.
 */
export async function customerDenial(
  context: Context,
  procedure: Procedure,
  id: string,
  scope?: CompiledScope,
): Promise<"NOT_FOUND" | "FORBIDDEN" | null> {
  if (!(await inScope(context, scope ?? (await customerScope(context)), id))) return "NOT_FOUND"
  return recordDenial(context, procedure, "customers", id)
}

/** `customerDenial` as a gate for each id, with a readable message for a shared customer. */
export async function assertCustomerAccess(
  context: Context,
  procedure: Procedure,
  ...ids: string[]
): Promise<void> {
  const scope = await customerScope(context)
  for (const id of ids) {
    const denial = await customerDenial(context, procedure, id, scope)
    if (denial === "FORBIDDEN") {
      throw new RpcError("FORBIDDEN", { message: SHARED_MESSAGE })
    }
    if (denial) throw new RpcError(denial)
  }
}

/** The record policy as a condition on `customers`, `undefined` without one. */
export const customerCondition = (scope: CompiledScope) =>
  withScope(scope, { table: customers }).where

/**
 * `customerDenial` for many ids with a bounded number of queries (one per chunk of ids). Outside the
 * policy, unknown, or in no channel where the admin holds the permission counts as `missing`; a
 * customer also linked to a channel without it as `skipped`.
 */
export async function partitionCustomers(context: Context, procedure: Procedure, ids: string[]) {
  const scope = await customerScope(context)
  const holds = channelPermission(context, procedure)?.holds
  const rows = await inChunks(
    ids,
    (chunk) =>
      context.platform.db
        .select({ id: customers.publicId, channelId: customerChannels.channelId })
        .from(customers)
        .leftJoin(customerChannels, eq(customerChannels.customerId, customers.id))
        .where(
          withScope(scope, { table: customers, where: inArray(customers.publicId, chunk) }).where,
        ),
    { parallel: true },
  )
  const linked = new Map<string, number[]>()
  for (const row of rows) {
    const channels = linked.get(row.id) ?? []
    if (row.channelId !== null) channels.push(row.channelId)
    linked.set(row.id, channels)
  }
  const allowed: string[] = []
  let missing = 0
  let skipped = 0
  for (const id of ids) {
    const channels = linked.get(id)
    if (!channels || (holds && channels.length > 0 && !channels.some(holds))) missing++
    else if (!holds || !channels.every(holds)) skipped++
    else allowed.push(id)
  }
  return { allowed, missing, skipped }
}

/** A channel-wide tag rename also needs the permission in every channel of each affected customer. */
export async function assertTagRenameAccess(
  context: Context,
  procedure: Procedure,
  channelId: number,
  tag: string,
): Promise<void> {
  const rows = await context.platform.db
    .selectDistinct({ channelId: customerChannels.channelId })
    .from(customerTags)
    .innerJoin(customerChannels, eq(customerChannels.customerId, customerTags.customerId))
    .where(
      and(
        eq(customerTags.tag, normalizeTag(tag)),
        sql`EXISTS (SELECT 1 FROM ${customerChannels} cc
          WHERE cc."customer_id" = ${customerTags.customerId} AND cc."channel_id" = ${channelId})`,
      ),
    )
  const holds = channelPermission(context, procedure)?.holds
  if (!holds || !rows.every((r) => holds(r.channelId))) {
    throw new RpcError("FORBIDDEN", { message: SHARED_MESSAGE })
  }
}
