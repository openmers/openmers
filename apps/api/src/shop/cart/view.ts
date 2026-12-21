import { cartImageLinks, type Platform } from "@openmers/core"
import type { LoadedCart } from "./current"

/** Public cart shape (`shopCartView`): public ids only, amounts in minor units. */
export async function cartView(
  ctx: { platform: Pick<Platform, "batch" | "storage">; now: number },
  loaded: LoadedCart | null,
  channelId: number,
) {
  if (!loaded) return { cart: null }
  const { config, data, totals } = loaded
  const links = await cartImageLinks(ctx, { id: data.cart.id, lines: data.lines })
  const priced = new Map(totals.lines.map((l) => [l.lineId, l]))
  const unavailable = new Map(totals.unavailable.map((u) => [u.lineId, u.reason]))
  const methodPublicId = (id: number | null) =>
    id === null ? null : (config.shippingMethods.find((m) => m.id === id)?.publicId ?? null)
  return {
    cart: {
      id: data.cart.publicId,
      version: data.cart.version,
      currency: data.cart.currency,
      email: data.cart.email,
      couponCodes: data.cart.couponCodes,
      shippingAddress: data.cart.shippingAddress,
      billingAddress: data.cart.billingAddress,
      shippingMethod: methodPublicId(totals.shipping.methodId),
      lines: data.lines.map((l) => {
        const p = priced.get(l.id)
        return {
          variant: l.variantPublicId,
          lineKey: l.lineKey,
          name: l.name,
          sku: l.sku,
          quantity: l.quantity,
          personalization: l.personalization,
          images: links.get(l.lineKey) ?? {},
          available: p !== undefined,
          reason: p === undefined ? (unavailable.get(l.id) ?? "NO_PRICE") : null,
          unitPrice: p?.unitPrice ?? null,
          amount: p?.amount ?? null,
          discount: p?.discount ?? null,
          tax: p?.tax ?? null,
          gross: p?.gross ?? null,
        }
      }),
      shippingOptions: totals.shipping.options.map((o) => ({
        id: o.publicId,
        name: o.name,
        amount: o.amount,
      })),
      paymentMethods: config.payments
        .forChannel(channelId)
        .map((m) => ({ code: m.code, name: m.name })),
      totals: {
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping.amount,
        tax: totals.tax,
        taxAdded: totals.gross - (totals.subtotal - totals.discount + totals.shipping.amount),
        net: totals.net,
        gross: totals.gross,
      },
    },
  }
}
