import { RpcError } from "@openmers/contract"
import { commerceSession, getDraftOrder, shopOrigin } from "@openmers/core"
import { customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { type LoadedCart, loadCart } from "../../shop/cart/current"

/** The draft's cart priced for its customer, as an order made from it here would be. */
export async function pricedDraft(context: ApiContext, id: string) {
  const draft = await getDraftOrder(context.platform, {
    channelId: context.ctx.channel.id,
    id,
  })
  let buyer = context
  if (draft.customer) {
    const [row] = await context.platform.db
      .select({ id: customers.id })
      .from(customers)
      .where(eq(customers.publicId, draft.customer.id))
    if (row) {
      const groups = await commerceSession(context.platform, row.id)
      buyer = { ...context, customer: { id: row.id, publicId: draft.customer.id, ...groups } }
    }
  }
  const cart = await loadCart(buyer, draft.cart)
  if (!cart) throw new RpcError("NOT_FOUND", { message: "draft order not found" })
  return { draft, cart }
}

/** What an order still needs; the checkout asks the customer for the rest. */
function missing({ data, totals }: LoadedCart) {
  if (totals.unavailable.length > 0) return "price" as const
  if (data.cart.customerId === null && !data.cart.email) return "contact" as const
  if (!totals.shipping.needsShipping) return null
  const chosen = totals.shipping.options.find((o) => o.methodId === totals.shipping.methodId)
  if (!data.cart.shippingAddress && chosen?.pickupLocationId == null) return "address" as const
  return chosen ? null : ("shipping" as const)
}

/** Address that opens the checkout with this draft in it. */
export async function draftLink(context: ApiContext, cartPublicId: string): Promise<string | null> {
  const origin = shopOrigin(context.ctx.channel, context)
  if (!origin) return null
  return `${origin}/api/pay/${await context.cartSigner.sign(cartPublicId)}`
}

export async function draftView(context: ApiContext, id: string) {
  const { draft, cart } = await pricedDraft(context, id)
  const { config, data, totals } = cart
  const { cart: cartPublicId, ...summary } = draft
  const priced = new Map(totals.lines.map((line) => [line.lineId, line]))
  const { cart: held } = data
  return {
    ...summary,
    lines: data.lines.map((line) => ({
      variant: line.customName ? null : line.variantPublicId,
      name: line.name,
      sku: line.customName ? null : line.sku,
      physical: line.physical,
      quantity: line.quantity,
      unitPrice: priced.get(line.id)?.unitPrice ?? null,
      amount: priced.get(line.id)?.amount ?? null,
    })),
    discount: held.draft?.discount ?? null,
    shippingMethod:
      config.shippingMethods.find((m) => m.id === held.shippingMethodId)?.publicId ?? null,
    shippingAmount: held.draft?.shippingAmount ?? null,
    shippingAddress: held.shippingAddress,
    billingAddress: held.billingAddress,
    totals: {
      subtotal: totals.subtotal,
      discount: totals.discount,
      shipping: totals.shipping.amount,
      tax: totals.tax,
      gross: totals.gross,
    },
    link: draft.order ? null : await draftLink(context, cartPublicId),
    missing: missing(cart),
  }
}
