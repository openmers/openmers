import { type Harness, NOW } from "../../../shop/checkout/testHarness"

let n = 0

/** Paid physical order with reserved stock, inserted directly (no shipping step in the harness). */
export function paidOrder(h: Harness, qty: number) {
  h.run("UPDATE product_variants SET fulfillment_type = 'physical'")
  const variantId = h.one<number>("SELECT id FROM product_variants WHERE public_id = ?", h.variant)
  const locationId = h.one<number>("SELECT id FROM stock_locations LIMIT 1")
  h.run(
    "UPDATE stock_levels SET reserved = ? WHERE variant_id = ? AND location_id = ?",
    qty,
    variantId,
    locationId,
  )
  const reservationId = h.run(
    `INSERT INTO checkout_reservations (public_id, cart_id, channel_id, snapshot, payment_method_id,
       status, expires_at, created_at, updated_at) VALUES (?, 0, 1, '{}',
       (SELECT id FROM payment_methods LIMIT 1), 'settled', ?, ?, ?)`,
    `rsv_t${++n}`,
    NOW,
    NOW,
    NOW,
  )
  h.run(
    `INSERT INTO stock_movements (variant_id, location_id, kind, quantity, units, ref_type, ref_id, created_at)
     VALUES (?, ?, 'reservation', ?, ?, 'reservation', ?, ?)`,
    variantId,
    locationId,
    qty,
    qty,
    reservationId,
    NOW,
  )
  const customerId = h.run(
    `INSERT INTO customers (public_id, email, email_normalized, source, created_at, updated_at)
     VALUES (?, ?, ?, 'checkout', ?, ?)`,
    `cus_t${n}`,
    `t${n}@example.com`,
    `t${n}@example.com`,
    NOW,
    NOW,
  )
  const publicId = `ord_t${n}`
  h.run(
    `INSERT INTO orders (public_id, number, channel_id, customer_id, reservation_id, currency,
       subtotal_net, tax_total, total_gross, discount_total, shipping_total, payment_status, lang,
       placed_at, updated_at) VALUES (?, ?, 1, ?, ?, 'USD', 2000, 400, 2400, 0, 0, 'paid', 'en', ?, ?)`,
    publicId,
    `T-${n}`,
    customerId,
    reservationId,
    NOW,
    NOW,
  )
  const linePublicId = `itm_t${n}`
  h.run(
    `INSERT INTO order_lines (public_id, order_id, variant_id, name, sku, unit_price_net,
       unit_price_gross, base_unit_price, quantity, stock_units, location_id)
     VALUES (?, (SELECT id FROM orders WHERE public_id = ?), ?, 'Item', 'SKU', 1000, 1200, 1000, ?, ?, ?)`,
    linePublicId,
    publicId,
    variantId,
    qty,
    qty,
    locationId,
  )
  return { orderId: publicId, lineId: linePublicId }
}

export function onHand(h: Harness) {
  return h.one<number>(
    "SELECT on_hand FROM stock_levels WHERE variant_id = (SELECT id FROM product_variants WHERE public_id = ?)",
    h.variant,
  )
}
