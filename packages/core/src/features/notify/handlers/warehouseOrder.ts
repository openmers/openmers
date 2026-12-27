// Mails to whoever packs at a stock location: what leaves from there once the order may ship, and word
// that it is cancelled. One mail per location with an address; the others hear nothing.
import { orders } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import { addressTextLines } from "../../../lib/address"
import {
  personalizationLabels,
  personalizationLabelsSql,
  personalizationRows,
} from "../../../lib/personalization"
import { lineStock } from "../../../lib/setParts"
import { type Platform, sqlStatement } from "../../../platform"
import { fulfillablePaymentSql } from "../../payments/fulfillablePayment"
import { toNotificationLang } from "../types"
import type { WarehouseOrderData } from "../types/warehouse_order"
import { resolveChannel } from "./message"
import { buildNotifyStatements } from "./shared"

type Load = { name: string; email: string; lines: WarehouseOrderData["lines"] }

/** What the order takes from each location that has an address to write to. */
async function loadsOf(p: Pick<Platform, "batch">, orderId: number, lang: string): Promise<Load[]> {
  const part = sql`CASE WHEN l."set_parts" IS NULL THEN NULL ELSE (SELECT json_extract(x."value", '$.name')
    FROM json_each(l."set_parts") x WHERE json_extract(x."value", '$.variantId') = ${lineStock.variantId}
    LIMIT 1) END`
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT w."id" AS "location", w."name" AS "location_name", w."fulfillment_email" AS "email",
        l."name", ${part} AS "part", l."personalization",
        ${personalizationLabelsSql(sql`l."variant_id"`)} AS "personalization_labels", s."bin",
        CASE WHEN sp."value" IS NULL THEN l."sku" ELSE (SELECT "sku" FROM "product_variants"
          WHERE "id" = ${lineStock.variantId}) END AS "sku",
        CASE WHEN sp."value" IS NULL THEN l."quantity" ELSE ${lineStock.units} END AS "quantity"
      FROM "order_lines" l ${lineStock.join}
      JOIN "stock_locations" w ON w."id" = ${lineStock.locationId}
      LEFT JOIN "stock_levels" s ON s."variant_id" = ${lineStock.variantId} AND s."location_id" = w."id"
      WHERE l."order_id" = ${orderId} AND l."fulfillment_type" = 'physical'
        AND coalesce(w."fulfillment_email", '') <> ''
      ORDER BY w."id", l."id"`),
  ])
  const loads = new Map<number, Load>()
  for (const row of rows) {
    const id = Number(row.location)
    const load = loads.get(id) ?? {
      name: String(row.location_name),
      email: String(row.email),
      lines: [],
    }
    const personalization = personalizationRows(
      typeof row.personalization === "string" ? JSON.parse(row.personalization) : null,
      personalizationLabels(row.personalization_labels, lang),
      lang,
    )
    load.lines.push({
      name: row.part ? `${row.name}: ${row.part}` : String(row.name),
      sku: String(row.sku ?? ""),
      quantity: Number(row.quantity),
      ...(row.bin ? { shelf: String(row.bin) } : {}),
      ...(personalization.length > 0 ? { personalization } : {}),
    })
    loads.set(id, load)
  }
  return [...loads.values()]
}

const phoneOf = (address: unknown) => {
  const phone = (address as { phone?: unknown } | null)?.phone
  return typeof phone === "string" && phone ? { phone } : {}
}

export const warehouseOrderHandler =
  (type: "warehouse_order" | "warehouse_order_cancelled"): JobHandler =>
  async (job, ctx) => {
    if (typeof job.payload.order !== "string") return
    const p = ctx.platform
    const [order] = await p.db
      .select({
        id: orders.id,
        number: orders.number,
        channelId: orders.channelId,
        address: orders.shippingAddress,
        ships: sql<number>`${fulfillablePaymentSql}`,
        method: sql<string | null>`(SELECT s."method_name" FROM "order_shipping_lines" s
          WHERE s."order_id" = "orders"."id" ORDER BY s."id" LIMIT 1)`,
      })
      .from(orders)
      .where(eq(orders.publicId, job.payload.order))
      .limit(1)
    if (!order) return
    if (type === "warehouse_order" && !order.ships) return
    const lang = toNotificationLang((await resolveChannel(p, order.channelId))?.lang)
    const loads = await loadsOf(p, order.id, lang)
    if (loads.length === 0) return
    const address = addressTextLines(order.address ?? null, lang).map((line) => ({ line }))
    const statements = await Promise.all(
      loads.map((load) =>
        buildNotifyStatements(p, {
          now: ctx.now,
          // two locations may share an address
          sourcePublicId: `${job.publicId}:${load.name}`,
          type,
          salesChannelId: order.channelId,
          lang,
          recipient: load.email,
          data: {
            number: order.number,
            location: load.name,
            lines: load.lines,
            ...(order.method ? { shippingMethod: order.method } : {}),
            ...(address.length > 0 ? { address, ...phoneOf(order.address) } : {}),
          } satisfies WarehouseOrderData,
        }),
      ),
    )
    await p.atomic(statements.flat())
  }
