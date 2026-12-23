import {
  cartLines,
  carts,
  checkoutReservations,
  digitalEntitlements,
  documents,
  orderLines,
  orders,
  productVariants,
} from "@openmers/db"
import { and, asc, desc, eq, sql } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Row caps of the commerce sections; a capped section is named in `truncated`. */
export const COMMERCE_EXPORT_LIMITS = {
  entitlements: 500,
  documents: 500,
  carts: 100,
  cartLines: 2000,
  reservations: 100,
} as const

type Db = Platform["db"]

const pick = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as never) : {}

/** Allow-list of the snapshot parts that are personal data; stock allocation and ids stay out. */
export function reservationView(snapshot: unknown) {
  const s = pick(snapshot)
  const addresses = pick(s.addresses)
  const lines = Array.isArray(s.lines) ? s.lines.map(pick) : []
  return {
    email: typeof s.email === "string" ? s.email : null,
    shippingAddress: addresses.shipping ?? null,
    billingAddress: addresses.billing ?? null,
    customerNote: typeof s.customerNote === "string" ? s.customerNote : null,
    appFields: Array.isArray(s.appFields) ? s.appFields : [],
    lines: lines.map((l) => ({
      variantId: l.variantPublicId ?? null,
      quantity: l.quantity ?? null,
      personalization: l.personalization ?? null,
    })),
  }
}

/**
 * Digital entitlements, order documents, carts and checkout reservations of the person. Download
 * token digests and storage keys never enter the copy. Reservations are matched like erasure does:
 * by snapshot customer id, or guest ones by e-mail.
 */
export function exportCommerceSections(db: Db, customerId: number, email: string) {
  const owned = sql`(json_extract(${checkoutReservations.snapshot}, '$.customerId') = ${customerId}
    OR (json_extract(${checkoutReservations.snapshot}, '$.customerId') IS NULL
      AND lower(json_extract(${checkoutReservations.snapshot}, '$.email')) = ${email.trim().toLowerCase()}))`
  const cartIds = sql`(SELECT ${carts.id} FROM ${carts} WHERE ${carts.customerId} = ${customerId}
    ORDER BY ${carts.updatedAt} DESC, ${carts.id} DESC LIMIT ${COMMERCE_EXPORT_LIMITS.carts})`
  return Promise.all([
    db
      .select({
        id: digitalEntitlements.publicId,
        lineName: orderLines.name,
        expiresAt: digitalEntitlements.expiresAt,
        downloadLimit: digitalEntitlements.downloadLimit,
        downloads: digitalEntitlements.downloads,
        revokedAt: digitalEntitlements.revokedAt,
        createdAt: digitalEntitlements.createdAt,
      })
      .from(digitalEntitlements)
      .innerJoin(orderLines, eq(orderLines.id, digitalEntitlements.orderLineId))
      .where(eq(digitalEntitlements.customerId, customerId))
      .orderBy(desc(digitalEntitlements.createdAt), desc(digitalEntitlements.id))
      .limit(COMMERCE_EXPORT_LIMITS.entitlements + 1),
    db
      .select({
        orderNumber: orders.number,
        kind: documents.kind,
        version: documents.version,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .innerJoin(orders, eq(orders.id, documents.orderId))
      .where(eq(orders.customerId, customerId))
      .orderBy(desc(documents.createdAt), desc(documents.id))
      .limit(COMMERCE_EXPORT_LIMITS.documents + 1),
    db
      .select({
        key: carts.id,
        id: carts.publicId,
        name: carts.name,
        status: carts.status,
        currency: carts.currency,
        email: carts.email,
        shippingAddress: carts.shippingAddress,
        billingAddress: carts.billingAddress,
        couponCodes: carts.couponCodes,
        createdAt: carts.createdAt,
        updatedAt: carts.updatedAt,
      })
      .from(carts)
      .where(sql`${carts.id} IN ${cartIds}`)
      .orderBy(desc(carts.updatedAt), desc(carts.id)),
    db
      .select({
        cartKey: cartLines.cartId,
        variantId: productVariants.publicId,
        sku: productVariants.sku,
        quantity: cartLines.quantity,
        personalization: cartLines.personalization,
      })
      .from(cartLines)
      .innerJoin(productVariants, eq(productVariants.id, cartLines.variantId))
      .where(and(sql`${cartLines.cartId} IN ${cartIds}`))
      .orderBy(asc(cartLines.cartId), asc(cartLines.id))
      .limit(COMMERCE_EXPORT_LIMITS.cartLines + 1),
    db
      .select({
        id: checkoutReservations.publicId,
        status: checkoutReservations.status,
        snapshot: checkoutReservations.snapshot,
        createdAt: checkoutReservations.createdAt,
      })
      .from(checkoutReservations)
      .where(owned)
      .orderBy(desc(checkoutReservations.createdAt), desc(checkoutReservations.id))
      .limit(COMMERCE_EXPORT_LIMITS.reservations + 1),
  ])
}
