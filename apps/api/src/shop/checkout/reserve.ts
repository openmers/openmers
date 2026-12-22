import { RpcError, TERMS_CONSENT } from "@openmers/contract"
import {
  availableCredit,
  closeCart,
  createReservation,
  getShopLegalPages,
  issueGuestToken,
  legalPolicyVersionFrom,
  legalSnapshot,
  MARKETING_EMAIL_CONSENT,
  type PaymentMethod,
  recordConsent,
  resolveOrderCompany,
  type ShopOriginInput,
  sendBankTransferDetails,
  settle,
  shopOrigin,
  startCheckout,
  updateCart,
  upsertCheckoutCustomer,
} from "@openmers/core"
import { CART_COOKIE, readCookie } from "../../auth/cartToken"
import type { ApiContext } from "../../rpc/base"
import {
  type IdempotencyScope,
  requireIdempotencyKey,
  withIdempotency,
} from "../../rpc/idempotency"
import { channelAddressChecker } from "../cart/checkoutAddress"
import { currentCart, loadCart } from "../cart/current"
import { requireConfirmedPhone } from "./phoneCode"

type Context = Parameters<typeof currentCart>[0] & ShopOriginInput & Pick<ApiContext, "notify">
type Input = {
  paymentMethod: string
  email?: string
  firstName?: string
  lastName?: string
  consents?: string[]
  note?: string
  company?: string
  version?: number
  total?: number
  useStoreCredit?: boolean
  phoneCode?: string
}

const HOSTED_HOLD_MS = 35 * 60_000
const MANUAL_HOLD_MS = 72 * 3_600_000

/**
 * Local hold: hosted pages get the provider session + tolerance (a webhook or reconciliation
 * releases them); manual methods use their `expiresInHours` argument when set (the sweep
 * releases them).
 */
export function holdMs(method: PaymentMethod): number {
  if (method.handler.kind !== "manual") return HOSTED_HOLD_MS
  const hours = method.args.expiresInHours
  return typeof hours === "number" && hours > 0 ? hours * 3_600_000 : MANUAL_HOLD_MS
}

/**
 * Key scope: the session customer, otherwise the signed cart cookie (read before the cart is
 * resolved, so a replay still matches after the cart closed).
 */
async function scopeOf(context: Context): Promise<IdempotencyScope> {
  const key = requireIdempotencyKey(context)
  if (context.customer) return { actorType: "customer", actorId: context.customer.id, key }
  const raw = readCookie(context.reqHeaders, CART_COOKIE)
  const cart = raw ? await context.cartSigner.verify(raw) : null
  return { actorType: "anonymous", actorId: 0, key: `${cart ?? "-"}:${key}` }
}

async function place(context: Context, input: Input, client: string) {
  let cart = await currentCart(context)
  if (!cart) throw new RpcError("NOT_FOUND", { message: "no cart" })
  if (input.version !== undefined && input.version !== cart.data.cart.version) {
    throw new RpcError("CART_CHANGED")
  }
  const { channel } = context.ctx
  const method = cart.config.payments
    .forChannel(channel.id)
    .find((m) => m.code === input.paymentMethod)
  if (!method) throw new RpcError("INVALID_INPUT", { message: "unknown payment method" })

  let data = cart.data
  // an existing row found by e-mail may belong to someone else, so only the signed-in customer or a
  // freshly created guest row may be opted in from this request
  let consentCustomerId = context.customer?.id ?? null
  if (!context.customer) {
    if (!channel.guestCheckout) throw new RpcError("UNAUTHENTICATED")
    const email = input.email ?? data.cart.email
    if (!email) throw new RpcError("INVALID_INPUT", { message: "email required" })
    // per-customer promotion limits are priced from the cart e-mail, so save it and price again
    if (email !== data.cart.email) {
      const { publicId, version } = data.cart
      await updateCart(context.ctx, { cartPublicId: publicId, version, patch: { email } })
      cart = (await loadCart(context, publicId)) ?? cart
      data = cart.data
    }
    // finds or creates the guest record; an existing profile is never changed
    // the checkout page asks for a name in the address only; the buyer is who the bill goes to
    const named = data.cart.billingAddress ?? data.cart.shippingAddress
    const nameOf = (key: "firstName" | "lastName") => {
      const value = input[key] ?? named?.[key]
      return typeof value === "string" ? value.trim() || null : null
    }
    const guest = await upsertCheckoutCustomer(context.ctx, {
      email,
      channelId: channel.id,
      firstName: nameOf("firstName"),
      lastName: nameOf("lastName"),
      locale: context.ctx.lang,
    })
    // snapshot-only binding: the guest cart itself stays without a customer
    data = { ...data, cart: { ...data.cart, customerId: guest.customerId, email } }
    if (guest.created) consentCustomerId = guest.customerId
  }
  const checkAddress = await channelAddressChecker(context.ctx.platform.db, channel.id)
  const raw = data.cart
  const shippingAddress = raw.shippingAddress ? checkAddress(raw.shippingAddress) : null
  const billingAddress = raw.billingAddress ? checkAddress(raw.billingAddress) : null
  data = { ...data, cart: { ...raw, shippingAddress, billingAddress } }
  // Only a signed-in customer's own membership can bind the order to a company; a guest stays
  // without one even when the e-mail matches an existing company member.
  const companyId = await resolveOrderCompany(
    context.platform,
    context.customer?.id ?? null,
    input.company,
  )
  // The chosen order company may differ from the customer's single approved company; price with it.
  const priced =
    companyId === null
      ? cart
      : ((await loadCart(context, cart.data.cart.publicId, { companyId })) ?? cart)
  const totals = priced.totals
  // the order company's price list may differ from the one the page was rendered with
  if (input.total !== undefined && input.total !== totals.gross) throw new RpcError("CART_CHANGED")
  if (input.useStoreCredit && !context.customer) {
    throw new RpcError("INVALID_INPUT", { message: "store credit requires a signed-in customer" })
  }
  let storeCredit: { customerId: number; amount: number } | null = null
  if (input.useStoreCredit && context.customer) {
    // credit another open checkout already holds is not available again
    const free = await availableCredit(context.platform, context.customer.id, totals.currency)
    const amount = Math.min(free, totals.gross)
    if (amount > 0) storeCredit = { customerId: context.customer.id, amount }
  }
  const now = context.now
  const expiresAt = now + holdMs(method)
  const legalPages = await legalSnapshot(context.ctx)
  const legalPolicyVersion = legalPolicyVersionFrom(legalPages)
  // Only a published, channel-linked terms or distance sales page makes the consent mandatory; shops
  // without one keep checking out without the box, which covers both.
  const legalLinks = await getShopLegalPages(context.ctx)
  if (
    legalLinks.some((page) => page.role === TERMS_CONSENT || page.role === "distance-sales") &&
    !input.consents?.includes(TERMS_CONSENT)
  ) {
    throw new RpcError("TERMS_REQUIRED", { message: "terms consent required" })
  }
  await requireConfirmedPhone(context, method, data.cart, input.phoneCode)
  const { publicId } = await createReservation(context.ctx, {
    data,
    totals,
    paymentMethodId: method.id,
    expiresAt,
    source: "web",
    companyId,
    legalPages,
    legalPolicyVersion,
    consents: Object.fromEntries((input.consents ?? []).map((c) => [c, now])),
    customerNote: input.note ?? null,
    storeCredit,
    lang: context.ctx.lang,
  })
  // the marketing box only grants; leaving it unticked never withdraws an earlier consent
  if (consentCustomerId && input.consents?.includes(MARKETING_EMAIL_CONSENT)) {
    await recordConsent(context.ctx, {
      customerId: consentCustomerId,
      granted: true,
      source: "checkout",
      textVersion: legalPolicyVersion,
    })
  }
  const payable = totals.gross - (storeCredit?.amount ?? 0)
  const shopUrl = shopOrigin(context.ctx.channel, context)
  const start =
    payable > 0
      ? await startCheckout(context.ctx, method, {
          publicId,
          amount: payable,
          currency: totals.currency,
          ...(data.cart.email ? { email: data.cart.email } : {}),
          shippingAddress,
          billingAddress,
          ...(client === "unknown" ? {} : { clientIp: client }),
          ...(shopUrl ? { shopUrl } : {}),
        })
      : null
  const placed =
    payable <= 0 || method.handler.settleOnConfirm
      ? await settle(context.ctx, { reservationPublicId: publicId })
      : null
  const next = placed
    ? { kind: "placed" as const }
    : start && "redirectUrl" in start
      ? { kind: "redirect" as const, url: start.redirectUrl }
      : {
          kind: "pending" as const,
          instructions: { ...(start && "instructions" in start ? start.instructions : {}) },
          emailed: Boolean(context.notify?.email) && data.cart.customerId !== null,
        }
  if (next.kind === "pending" && data.cart.customerId !== null) {
    await sendBankTransferDetails(context.ctx, {
      reservationPublicId: publicId,
      channelId: channel.id,
      customerId: data.cart.customerId,
      lang: context.ctx.lang,
      instructions: next.instructions,
    })
  }
  // nothing is left to do in the shop: a cart kept open would be bought a second time
  if (next.kind === "pending") await closeCart(context.ctx, { cartPublicId: data.cart.publicId })
  return {
    reservation: publicId,
    expiresAt,
    next,
    order: placed ? { id: placed.orderPublicId, number: placed.number } : null,
    guestToken:
      placed && !context.customer ? await issueGuestToken(context.ctx, placed.orderPublicId) : null,
  }
}

/** `shop.checkout.reserve`: `Idempotency-Key` required; same key + body → same reservation. */
export async function reserve(context: Context, input: Input, client: string) {
  return withIdempotency(context, await scopeOf(context), input, () =>
    place(context, input, client),
  )
}
