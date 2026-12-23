import { addLine, addVariant, setPrices, setVariantComponents } from "@openmers/core"
import type Database from "better-sqlite3"
import { NOW } from "../catalog/helpers"
import { seedSettle } from "./settleHelpers"

/** Two stocked variants (a, b) and a third, `set`, that is sold as 2 × a + 1 × b. */
export async function seedSet(conn: Database.Database, stock: { a: number; b: number }) {
  const s = await seedSettle(conn, stock)
  const set = await addVariant(s.ctx, {
    productPublicId: s.product,
    variant: { sku: "SET-1", taxCategoryCode: "standard" },
  })
  const list = conn.prepare("SELECT public_id FROM price_lists").pluck().get() as string
  await setPrices(s.ctx, {
    priceListPublicId: list,
    items: [{ variantPublicId: set.publicId, amount: 3000 }],
  })
  conn.prepare("UPDATE product_variants SET fulfillment_type = 'physical'").run()
  const compose = (
    components: { variantId: string; quantity: number }[],
    variantId = set.publicId,
  ) => setVariantComponents(s.ctx, { variantId, components })
  await compose([
    { variantId: s.variants.a, quantity: 2 },
    { variantId: s.variants.b, quantity: 1 },
  ])
  // shipping methods are out of scope: digital lines need none
  conn.prepare("UPDATE product_variants SET fulfillment_type = 'digital'").run()
  const cartOf = async (variantPublicId: string, quantity: number) => {
    const cart = s.cart()
    conn.prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?").run(s.customerId, cart)
    await addLine({ platform: s.p, now: NOW }, { cartPublicId: cart, variantPublicId, quantity })
    return cart
  }
  return { ...s, set: set.publicId, compose, cartOf }
}
