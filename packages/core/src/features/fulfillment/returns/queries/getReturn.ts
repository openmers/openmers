import { sql } from "drizzle-orm"
import { sqlStatement } from "../../../../platform"
import { draftOrderNumber } from "../../../draftOrders/types"
import { parseStoredLines } from "../loadReturn"
import {
  type ReturnCtx,
  ReturnError,
  type ReturnKind,
  type ReturnShipmentStatus,
  type ReturnState,
} from "../types"

export type ReturnLineView = { orderLinePublicId: string; quantity: number; restockable: boolean }

export type ReturnView = {
  publicId: string
  orderPublicId: string
  state: ReturnState
  kind: ReturnKind
  reason: string | null
  /** What the customer asked for in place of the money. */
  wantsInstead: string | null
  noticeChannel: string | null
  noticeAt: number | null
  returnCode: string | null
  shipmentStatus: ReturnShipmentStatus | null
  shipmentCarrier: string | null
  trackingNumber: string | null
  rejectionReason: string | null
  createdAt: number
  restockingPercent: number
  returnShippingFee: number
  /** The draft that replaces the goods, and the order made from it. */
  exchange: { draft: string; number: string; order: string | null } | null
  lines: ReturnLineView[]
}

/** One return with its lines; `orderLinePublicId` is resolved from the internal stored ids. */
export async function getReturn(
  ctx: Pick<ReturnCtx, "platform" | "channelId">,
  returnPublicId: string,
): Promise<ReturnView> {
  const [rows = [], lineRows = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT r."public_id", r."state", r."kind", r."reason", r."wants_instead", r."notice_channel",
        r."notice_at", r."return_code", r."shipment_status", r."shipment_carrier",
        r."tracking_number", r."rejection_reason", r."created_at", r."lines",
        r."restocking_percent", r."return_shipping_fee",
        d."public_id" AS "draft_public_id", d."seq" AS "draft_seq",
        (SELECT x."public_id" FROM "orders" x JOIN "checkout_reservations" v
          ON v."id" = x."reservation_id" WHERE v."cart_id" = d."cart_id" LIMIT 1) AS "new_order",
        o."public_id" AS "order_public_id"
      FROM "returns" r JOIN "orders" o ON o."id" = r."order_id"
      LEFT JOIN "draft_orders" d ON d."return_id" = r."id"
      WHERE r."public_id" = ${returnPublicId} AND o."channel_id" = ${ctx.channelId}`),
    sqlStatement(sql`SELECT l."id", l."public_id" FROM "order_lines" l
      JOIN "returns" r ON r."order_id" = l."order_id"
      WHERE r."public_id" = ${returnPublicId}`),
  ])
  const row = rows[0]
  if (!row) throw new ReturnError("NOT_FOUND", "return not found")
  const publicById = new Map<number, string>()
  for (const line of lineRows) publicById.set(Number(line.id), String(line.public_id))
  return {
    publicId: String(row.public_id),
    orderPublicId: String(row.order_public_id),
    state: String(row.state) as ReturnState,
    kind: String(row.kind) as ReturnKind,
    reason: row.reason == null ? null : String(row.reason),
    wantsInstead: row.wants_instead == null ? null : String(row.wants_instead),
    noticeChannel: row.notice_channel == null ? null : String(row.notice_channel),
    noticeAt: row.notice_at == null ? null : Number(row.notice_at),
    returnCode: row.return_code == null ? null : String(row.return_code),
    shipmentStatus:
      row.shipment_status == null ? null : (String(row.shipment_status) as ReturnShipmentStatus),
    shipmentCarrier: row.shipment_carrier == null ? null : String(row.shipment_carrier),
    trackingNumber: row.tracking_number == null ? null : String(row.tracking_number),
    rejectionReason: row.rejection_reason == null ? null : String(row.rejection_reason),
    createdAt: Number(row.created_at),
    restockingPercent: Number(row.restocking_percent),
    returnShippingFee: Number(row.return_shipping_fee),
    exchange:
      row.draft_public_id == null
        ? null
        : {
            draft: String(row.draft_public_id),
            number: draftOrderNumber(Number(row.draft_seq)),
            order: row.new_order == null ? null : String(row.new_order),
          },
    lines: parseStoredLines(row.lines).map((line) => ({
      orderLinePublicId: publicById.get(line.orderLineId) ?? "",
      quantity: line.quantity,
      restockable: line.restockable,
    })),
  }
}
