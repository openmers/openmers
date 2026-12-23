import { orders } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"
import { jsonRecord } from "../queries/jsonRecord"

/** A line the buyer sees on the order, e.g. a licence number; kept in `orders.custom_fields.info`. */
export type OrderInfoLine = { label: string; value: string }

/** The lines of every source, in the order the sources first wrote. */
export function orderInfoOf(customFields: unknown): OrderInfoLine[] {
  const fields = typeof customFields === "string" ? jsonRecord(customFields) : customFields
  const info = (fields as { info?: unknown } | null)?.info
  if (typeof info !== "object" || info === null) return []
  return Object.values(info as Record<string, OrderInfoLine[]>).flat()
}

/**
 * Replaces the lines one source keeps on an order; none removes them. The rest of `custom_fields` and the
 * lines of others stay, also when two write at once. Answers whether there is such an order.
 */
export async function setOrderInfo(
  p: Pick<Platform, "db" | "atomic">,
  input: { orderPublicId: string; source: string; lines: readonly OrderInfoLine[] },
  now: number,
): Promise<boolean> {
  const path = `$.info."${input.source}"`
  const fields = sql`coalesce(${orders.customFields}, '{}')`
  const value =
    input.lines.length === 0
      ? sql`json_remove(${fields}, ${path})`
      : // `$.info` first: SQLite does not create two levels at once
        sql`json_set(json_insert(${fields}, '$.info', json('{}')), ${path}, json(${JSON.stringify(input.lines)}))`
  const [result] = await p.atomic([
    p.db
      .update(orders)
      .set({ customFields: value, updatedAt: now })
      .where(eq(orders.publicId, input.orderPublicId))
      .toSQL(),
  ])
  return (result ?? 0) > 0
}
