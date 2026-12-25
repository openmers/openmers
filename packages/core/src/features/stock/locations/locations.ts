import { channelStockLocations, stockLocations } from "@openmers/db"
import { and, asc, eq, isNull, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../catalog/products/types"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { locationIdByPublicId } from "../levels/statements"
import { assertCount, type StockCtx, StockError } from "../types"

export type CreateLocationInput = {
  name: string
  addressLine1?: string | null
  addressLine2?: string | null
  city?: string | null
  region?: string | null
  district?: string | null
  postalCode?: string | null
  /** ISO 3166-1 alpha-2. */
  countryCode?: string | null
  active?: boolean
  pickupEnabled?: boolean
  /** Mails the orders that leave from here to whoever packs them. */
  fulfillmentEmail?: string | null
  /** Priority of the link to `ctx.channel` (lower first); defaults to 0. */
  channelPriority?: number
}

function checkedLocation<T extends Partial<CreateLocationInput>>(input: T): T {
  const name = input.name?.trim()
  if (name === "") throw new StockError("INVALID_INPUT", "location name cannot be empty")
  if (input.countryCode != null && !/^[A-Z]{2}$/.test(input.countryCode)) {
    throw new StockError("INVALID_INPUT", "country code must be two uppercase letters")
  }
  if (input.channelPriority !== undefined) assertCount(input.channelPriority, "priority")
  return name === undefined ? input : { ...input, name }
}

/**
 * Warehouse + its `ctx.channel` link + audit in one `atomic()`. The link is always written so the
 * location never lands outside every channel's scope; `linkLocationToChannel` changes the priority.
 */
export async function createLocation(
  ctx: StockCtx,
  input: CreateLocationInput,
): Promise<{ publicId: string }> {
  const { channelPriority = 0, ...location } = checkedLocation(input)
  const { name } = location
  const p = ctx.platform
  const publicId = await insertWithPublicId(
    p,
    (publicId) => [
      p.db
        .insert(stockLocations)
        .values({ ...location, publicId, createdAt: ctx.now, updatedAt: ctx.now })
        .toSQL(),
      p.db
        .insert(channelStockLocations)
        .values({
          channelId: ctx.channel.id,
          locationId: locationIdByPublicId(publicId),
          priority: channelPriority,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .toSQL(),
      auditStatement(
        p.db,
        {
          actor: auditActorOf(ctx),
          action: "stock:write",
          entityType: "stock_location",
          entityPublicId: publicId,
          channelId: ctx.channel.id,
          after: { publicId, name },
          requestId: ctx.requestId,
        },
        ctx.now,
      ),
    ],
    { prefix: PUBLIC_ID_PREFIXES.stock_locations },
  )
  return { publicId }
}

/** `channelPriority` changes the order of `ctx.channel`; what is left out stays as it is. */
export type UpdateLocationInput = { locationPublicId: string; patch: Partial<CreateLocationInput> }

/** Changes a warehouse, its place in the channel and writes the audit row in one `atomic()`. */
export async function updateLocation(
  ctx: StockCtx,
  { locationPublicId, patch }: UpdateLocationInput,
): Promise<{ changed: boolean }> {
  const { channelPriority, ...fields } = checkedLocation(patch)
  const p = ctx.platform
  const [current] = await p.db
    .select()
    .from(stockLocations)
    .where(and(eq(stockLocations.publicId, locationPublicId), isNull(stockLocations.deletedAt)))
    .limit(1)
  if (!current) throw new StockError("NOT_FOUND", "location not found")
  const keys = (Object.keys(fields) as (keyof typeof fields)[]).filter(
    (key) => fields[key] !== undefined && fields[key] !== current[key],
  )
  const [link] =
    channelPriority === undefined
      ? []
      : await p.db
          .select({ priority: channelStockLocations.priority })
          .from(channelStockLocations)
          .where(
            and(
              eq(channelStockLocations.locationId, current.id),
              eq(channelStockLocations.channelId, ctx.channel.id),
            ),
          )
  const ranked = channelPriority !== undefined && link?.priority !== channelPriority
  if (keys.length === 0 && !ranked) return { changed: false }
  const pick = (from: Partial<CreateLocationInput>) =>
    Object.fromEntries(keys.map((key) => [key, from[key]]))
  await p.atomic([
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "stock:write",
        entityType: "stock_location",
        entityPublicId: locationPublicId,
        channelId: ctx.channel.id,
        before: {
          ...pick(current),
          ...(ranked ? { channelPriority: link?.priority ?? null } : {}),
        },
        after: { ...pick(fields), ...(ranked ? { channelPriority } : {}) },
        requestId: ctx.requestId,
      },
      ctx.now,
    ),
    p.db
      .update(stockLocations)
      .set({ ...pick(fields), updatedAt: ctx.now })
      .where(eq(stockLocations.id, current.id))
      .toSQL(),
    ...(ranked ? [channelLink(ctx, locationPublicId, channelPriority)] : []),
  ])
  return { changed: true }
}

function channelLink(ctx: StockCtx, locationPublicId: string, priority: number): AtomicStatement {
  const insert = guardedInsertStatement(
    channelStockLocations,
    {
      channelId: ctx.channel.id,
      locationId: locationIdByPublicId(locationPublicId),
      priority,
      createdAt: ctx.now,
      updatedAt: ctx.now,
    },
    sql`EXISTS (SELECT 1 FROM ${stockLocations} WHERE ${stockLocations.publicId} = ${locationPublicId}
      AND ${stockLocations.deletedAt} IS NULL)`,
  )
  return {
    ...insert,
    sql: `${insert.sql} on conflict ("channel_id", "location_id") do update set
      "priority" = excluded."priority", "updated_at" = excluded."updated_at"`,
  }
}

/** Links the warehouse to `ctx.channel` or updates its priority (lower first); `NOT_FOUND` if the warehouse is missing. */
export async function linkLocationToChannel(
  ctx: StockCtx,
  input: { locationPublicId: string; priority: number },
): Promise<void> {
  assertCount(input.priority, "priority")
  const result = await ctx.platform.atomic([
    channelLink(ctx, input.locationPublicId, input.priority),
  ])
  if (!affected(result, 0)) throw new StockError("NOT_FOUND", "location not found")
}

export type LocationItem = {
  publicId: string
  name: string
  addressLine1: string | null
  addressLine2: string | null
  city: string | null
  region: string | null
  district: string | null
  postalCode: string | null
  countryCode: string | null
  active: boolean
  pickupEnabled: boolean
  fulfillmentEmail: string | null
  /** The priority if linked to `ctx.channel`, otherwise `null`. */
  channelPriority: number | null
}

/** Warehouse list (a table with few rows), the one orders leave from first; the channel link is joined via the PK. */
export async function listLocations(ctx: Pick<StockCtx, "platform" | "channel">) {
  const rows: LocationItem[] = await ctx.platform.db
    .select({
      publicId: stockLocations.publicId,
      name: stockLocations.name,
      addressLine1: stockLocations.addressLine1,
      addressLine2: stockLocations.addressLine2,
      city: stockLocations.city,
      region: stockLocations.region,
      district: stockLocations.district,
      postalCode: stockLocations.postalCode,
      countryCode: stockLocations.countryCode,
      active: stockLocations.active,
      pickupEnabled: stockLocations.pickupEnabled,
      fulfillmentEmail: stockLocations.fulfillmentEmail,
      channelPriority: channelStockLocations.priority,
    })
    .from(stockLocations)
    .leftJoin(
      channelStockLocations,
      and(
        eq(channelStockLocations.locationId, stockLocations.id),
        eq(channelStockLocations.channelId, ctx.channel.id),
      ),
    )
    .where(isNull(stockLocations.deletedAt))
    .orderBy(
      sql`${channelStockLocations.priority} IS NULL`,
      asc(channelStockLocations.priority),
      asc(stockLocations.id),
    )
  return rows
}
