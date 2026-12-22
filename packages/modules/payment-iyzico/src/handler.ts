import {
  type CheckoutStart,
  type CheckoutTarget,
  type HandlerArgs,
  type HandlerCtx,
  type HandlerResult,
  type Normalized,
  PaymentError,
  type PaymentHandler,
  type PaymentRef,
  type WebhookRequest,
} from "@openmers/core"
import { configOf, type IyzicoArgs, readArgs } from "./args"
import {
  type InitializeResponse,
  normalizeDetail,
  type OperationResponse,
  type PaymentDetail,
  providerFailure,
} from "./detail"
import { type FetchLike, postJson } from "./http"
import { minorToDecimal } from "./money"
import { verifyIyzicoWebhook } from "./webhook"

const INIT_PATH = "/payment/iyzipos/checkoutform/initialize/auth/ecom"
const CHECKOUT_DETAIL_PATH = "/payment/iyzipos/checkoutform/auth/ecom/detail"
const DETAIL_PATH = "/payment/detail"
const POSTAUTH_PATH = "/payment/postauth"
const REFUND_PATH = "/payment/refund"
const FORM_CONTENT_TYPE = "application/x-www-form-urlencoded"

/**
 * The checkout form posts `application/x-www-form-urlencoded` `token=...` to `callbackUrl`.
 * Pure: the route uses the token only as a reference and re-reads the truth with `fetchStatus`.
 */
function browserReturn(request: WebhookRequest): string | null {
  const type = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()
  if (type !== FORM_CONTENT_TYPE) return null
  const token = new URLSearchParams(request.body).get("token")
  return token !== null && token !== "" ? token : null
}

/** iyzico refuses empty fields; this stands in for what a checkout did not ask for (digital goods). */
const MISSING = "Not provided"
const countryName = new Intl.DisplayNames(["en"], { type: "region" })

function iyzicoAddress(address: CheckoutTarget["shippingAddress"]) {
  const lines = [address?.addressLine1, address?.addressLine2, address?.district, address?.region]
  return {
    address: lines.filter(Boolean).join(", ") || MISSING,
    ...(address?.postalCode ? { zipCode: address.postalCode } : {}),
    contactName:
      [address?.firstName, address?.lastName].filter(Boolean).join(" ") ||
      address?.company ||
      MISSING,
    city: address?.city ?? MISSING,
    country: (address && countryName.of(address.country)) ?? MISSING,
  }
}

function checkoutPayload(args: IyzicoArgs, target: CheckoutTarget): Record<string, unknown> {
  const price = minorToDecimal(target.amount, target.currency)
  const billing = target.billingAddress ?? target.shippingAddress
  const billingAddress = iyzicoAddress(billing)
  const taxId = billing?.taxId ?? ""
  const buyer = {
    id: target.publicId,
    name: billing?.firstName || billing?.company || MISSING,
    surname: billing?.lastName || billing?.company || MISSING,
    email: target.email ?? "buyer@example.com",
    // iyzico's documented stand-in when the buyer gave no national id
    identityNumber: /^\d{11}$/.test(taxId) ? taxId : "11111111111",
    ...(billing?.phone ? { gsmNumber: billing.phone } : {}),
    registrationAddress: billingAddress.address,
    city: billingAddress.city,
    country: billingAddress.country,
    ip: target.clientIp ?? args.ip,
  }
  return {
    locale: args.locale,
    conversationId: target.publicId,
    price,
    paidPrice: price,
    // Single payment only: installment fees would make the charge differ from the reservation.
    enabledInstallments: [1],
    currency: target.currency,
    basketId: target.publicId,
    paymentGroup: "PRODUCT",
    callbackUrl: callbackUrl(args),
    buyer,
    shippingAddress: iyzicoAddress(target.shippingAddress ?? billing),
    billingAddress,
    basketItems: [
      { id: target.publicId, name: "Order", category1: "General", itemType: "PHYSICAL", price },
    ],
  }
}

/**
 * iyzico payment handler: hosted checkout form for creation, `/payment/detail` (or the checkout
 * form result by token) for re-reading truth, pre-auth `postauth` for capture and
 * `/payment/refund` for refunds. Injected `fetch` keeps tests offline.
 */
export function createIyzicoPaymentHandler(deps: { fetch?: FetchLike } = {}): PaymentHandler {
  const doFetch: FetchLike = deps.fetch ?? ((input, init) => fetch(input, init))

  async function createCheckout(
    ctx: HandlerCtx,
    target: CheckoutTarget,
    handlerArgs: HandlerArgs,
  ): Promise<CheckoutStart> {
    const args = readArgs(handlerArgs)
    const response = await postJson<InitializeResponse>(
      configOf(args, doFetch),
      INIT_PATH,
      checkoutPayload(args, target),
    )
    if (response.status === "failure") throw providerFailure(response)
    // the form token is what `fetchStatus` looks up; `tokenExpireTime` is in seconds
    const session = response.token
      ? {
          reference: response.token,
          ...(typeof response.tokenExpireTime === "number"
            ? { expiresAt: ctx.now + response.tokenExpireTime * 1000 }
            : {}),
        }
      : undefined
    if (response.paymentPageUrl) return { redirectUrl: response.paymentPageUrl, session }
    if (response.token) {
      return {
        session,
        pending: true,
        instructions: {
          token: response.token,
          checkoutFormContent: response.checkoutFormContent ?? null,
        },
      }
    }
    throw new PaymentError("UNKNOWN_EVENT", "iyzico: checkout form session is missing a token")
  }

  async function verifyWebhook(
    _ctx: HandlerCtx,
    request: WebhookRequest,
    handlerArgs: HandlerArgs,
  ): Promise<Normalized | null> {
    return verifyIyzicoWebhook(readArgs(handlerArgs), request)
  }

  async function fetchStatus(
    _ctx: HandlerCtx,
    reference: string,
    handlerArgs: HandlerArgs,
  ): Promise<Normalized> {
    const args = readArgs(handlerArgs)
    const config = configOf(args, doFetch)
    // iyzico payment ids are numeric; checkout form tokens are UUIDs. Try the matching lookup.
    const detail = /^\d+$/.test(reference)
      ? await postJson<PaymentDetail>(config, DETAIL_PATH, {
          locale: args.locale,
          paymentId: reference,
        })
      : await postJson<PaymentDetail>(config, CHECKOUT_DETAIL_PATH, {
          locale: args.locale,
          token: reference,
        })
    if (detail.status === "failure") throw providerFailure(detail)
    return normalizeDetail(detail, reference)
  }

  async function capture(
    _ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    handlerArgs: HandlerArgs,
  ): Promise<HandlerResult> {
    if (!payment.reference) {
      throw new PaymentError("INVALID_INPUT", "iyzico: payment reference missing")
    }
    const args = readArgs(handlerArgs)
    const response = await postJson<OperationResponse>(configOf(args, doFetch), POSTAUTH_PATH, {
      locale: args.locale,
      conversationId: payment.publicId,
      paymentId: payment.reference,
      price: minorToDecimal(amount, payment.currency),
      currency: payment.currency,
      ip: args.ip,
    })
    if (response.status === "failure") {
      return { ok: false, reason: response.errorMessage ?? "capture declined" }
    }
    return { ok: true }
  }

  async function refund(
    _ctx: HandlerCtx,
    payment: PaymentRef,
    amount: number,
    handlerArgs: HandlerArgs,
  ): Promise<HandlerResult> {
    if (!payment.reference) {
      throw new PaymentError("INVALID_INPUT", "iyzico: payment reference missing")
    }
    const args = readArgs(handlerArgs)
    const config = configOf(args, doFetch)
    // Refunds are per basket line, so the payment transaction id is read from the payment detail.
    const detail = await postJson<PaymentDetail>(config, DETAIL_PATH, {
      locale: args.locale,
      paymentId: payment.reference,
    })
    if (detail.status === "failure") throw providerFailure(detail)
    const transactionId = detail.itemTransactions?.find(
      (item) => typeof item.paymentTransactionId === "string",
    )?.paymentTransactionId
    if (!transactionId) {
      throw new PaymentError("UNKNOWN_EVENT", "iyzico: no payment transaction to refund")
    }
    const response = await postJson<OperationResponse>(config, REFUND_PATH, {
      locale: args.locale,
      conversationId: payment.publicId,
      paymentTransactionId: transactionId,
      price: minorToDecimal(amount, payment.currency),
      currency: payment.currency,
      ip: args.ip,
    })
    if (response.status === "failure") {
      return { ok: false, reason: response.errorMessage ?? "refund declined" }
    }
    const providerRefundId =
      typeof response.refundHostReference === "string" ? response.refundHostReference : undefined
    return { ok: true, ...(providerRefundId ? { providerRefundId } : {}) }
  }

  return {
    code: "iyzico",
    kind: "hosted",
    browserReturn,
    createCheckout,
    verifyWebhook,
    fetchStatus,
    capture,
    refund,
  }
}

/** Default handler backed by the global `fetch`; register it by its `code`. */
export const iyzicoPaymentHandler: PaymentHandler = createIyzicoPaymentHandler()

function callbackUrl(args: IyzicoArgs): string {
  if (!args.callbackUrl) throw new PaymentError("INVALID_INPUT", "iyzico callback URL is not set")
  return args.callbackUrl
}
