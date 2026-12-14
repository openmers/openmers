import { orderTags } from "@openmers/db"
import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"

/** All tags of an order, alphabetical. */
export async function listOrderTags(
  platform: Pick<Platform, "batch">,
  orderId: number,
): Promise<string[]> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT ${orderTags.tag} FROM ${orderTags}
      WHERE ${orderTags.orderId} = ${orderId} ORDER BY ${orderTags.tag}`),
  ])
  return rows.map((row) => String(row.tag))
}

export async function countOrderTags(
  platform: Pick<Platform, "batch">,
  orderId: number,
): Promise<number> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT count(*) AS "count" FROM ${orderTags}
      WHERE ${orderTags.orderId} = ${orderId}`),
  ])
  return Number(rows[0]?.count ?? 0)
}

export async function hasOrderTag(
  platform: Pick<Platform, "batch">,
  orderId: number,
  tag: string,
): Promise<boolean> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT 1 FROM ${orderTags}
      WHERE ${orderTags.orderId} = ${orderId} AND ${orderTags.tag} = ${tag}`),
  ])
  return Boolean(rows[0])
}
