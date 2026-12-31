import {
  cartImageLinks,
  deliveryCountries,
  deliveryWindow,
  fieldLabels,
  imageView,
  offeredIn,
  type Platform,
  paymentFee,
  quantityRule,
  variantCards,
  withoutTerms,
} from "@openmers/core"
import type { LoadedCart } from "./current"
import { cartDiscounts } from "./discounts"
import { pickupPlaces } from "./pickup"

/** Public cart shape (`shopCartView`): public ids only, amounts in minor units. */
export async function cartView(
  ctx: { platform: Pick<Platform, "batch" | "db" | "storage">; now: number },
  loaded: LoadedCart | null,
  channel: { id: number; timezone: string | null },
  lang: string,
  /** Company the order would be for; decides whether paying later is offered. */
  companyId: number | null = null,
) {
  if (!loaded) return { cart: null }
  const { config, data, totals } = loaded
  const channelId = channel.id
  const estimates = data.shippingOptions?.estimates
  const [links, cards, places, methods] = await Promise.all([
    cartImageLinks(ctx, { id: data.cart.id, lines: data.lines }),
    variantCards(ctx.platform, {
      channelId,
      lang,
      variantPublicIds: data.lines.map((l) => l.variantPublicId),
    }),
    pickupPlaces(ctx, loaded, channelId),
    withoutTerms(ctx.platform, config.payments.forChannel(channelId), companyId, ctx.now, totals),
  ])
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
      discounts: cartDiscounts(totals, config.promotions.get(channelId) ?? []),
      tipPercent: data.cart.tip && "percent" in data.cart.tip ? data.cart.tip.percent : null,
      prepared: Boolean(data.cart.draft),
      shippingAddress: data.cart.shippingAddress,
      billingAddress: data.cart.billingAddress,
      shippingMethod: methodPublicId(totals.shipping.methodId),
      lines: data.lines.map((l) => {
        const p = priced.get(l.id)
        const card = cards.get(l.variantPublicId)
        return {
          variant: l.variantPublicId,
          lineKey: l.lineKey,
          name: l.name,
          sku: l.sku,
          slug: card?.slug ?? null,
          thumb: card?.image ? imageView(ctx.platform.storage, card.image) : null,
          quantity: l.quantity,
          ...(l.gift ? { gift: true } : {}),
          quantityRule: quantityRule(l.minOrderQty, l.orderMultiple),
          personalization: l.personalization,
          labels: l.personalization ? fieldLabels(l, lang) : {},
          images: links.get(l.lineKey) ?? {},
          available: p !== undefined,
          reason: p === undefined ? (unavailable.get(l.id) ?? "NO_PRICE") : null,
          unitPrice: p?.unitPrice ?? null,
          unitPriceBefore: p?.unitPriceBefore ?? null,
          amount: p?.amount ?? null,
          discount: p?.discount ?? null,
          tax: p?.tax ?? null,
          gross: p?.gross ?? null,
        }
      }),
      shippingOptions: totals.shipping.options.map((o) => ({
        id: o.publicId,
        name: o.name,
        description: o.description ?? null,
        amount: o.amount,
        delivery: estimates
          ? deliveryWindow(estimates, o.publicId, ctx.now, channel.timezone ?? "")
          : null,
      })),
      pickup: places.map(({ place }) => place),
      needsShipping: totals.shipping.needsShipping,
      deliveryCountries: totals.shipping.needsShipping
        ? deliveryCountries(config.shippingMethods, channelId, config.tax.zones)
        : null,
      paymentMethods: offeredIn(methods, {
        currency: data.cart.currency,
        defaultCurrency: data.defaultCurrency,
      }).map((m) => ({
        code: m.code,
        name: m.name,
        fee: paymentFee(m),
        online: m.handler.kind === "hosted",
      })),
      totals: {
        subtotal: totals.subtotal,
        discount: totals.discount,
        shipping: totals.shipping.amount,
        tax: totals.tax,
        taxAdded:
          totals.gross - (totals.subtotal - totals.discount + totals.shipping.amount + totals.tip),
        tip: totals.tip,
        net: totals.net,
        gross: totals.gross,
      },
    },
  }
}
