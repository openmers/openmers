import { sql } from "drizzle-orm"

// These expressions read `order_lines` aliased `l`. The order read offers what the
// server accepts: the shop and the admin never show more.

/** Delivered units of the line. */
export const deliveredQuantitySql = sql`coalesce((SELECT sum(fl."quantity")
  FROM "fulfillment_lines" fl
  JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
  WHERE fl."order_line_id" = l."id" AND f."state" = 'delivered'), 0)`

/** Delivered units minus those on returns that are not rejected, floored at zero. */
export const returnableQuantitySql = sql`max(0, ${deliveredQuantitySql} - coalesce((
  SELECT sum(json_extract(j.value, '$.quantity'))
  FROM "returns" r, json_each(r."lines") j
  WHERE r."order_id" = l."order_id" AND r."state" <> 'rejected'
    AND json_extract(j.value, '$.order_line_id') = l."id"), 0))`

/** Physical units not on a shipment yet; a cancelled order ships nothing. */
export const shippableQuantitySql = sql`CASE WHEN l."fulfillment_type" <> 'physical'
    OR EXISTS (SELECT 1 FROM "orders" o WHERE o."id" = l."order_id" AND o."state" = 'cancelled')
  THEN 0 ELSE max(0, l."quantity" - coalesce((SELECT sum(fl."quantity")
    FROM "fulfillment_lines" fl
    JOIN "fulfillments" f ON f."id" = fl."fulfillment_id"
    WHERE fl."order_line_id" = l."id" AND f."state" <> 'cancelled'), 0)) END`
