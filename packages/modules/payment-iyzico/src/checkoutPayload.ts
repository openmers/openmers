import { type CheckoutTarget, PaymentError } from "@openmers/core"
import type { IyzicoArgs } from "./args"
import { minorToDecimal } from "./money"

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

/** Body of the "open a hosted checkout form" request. */
export function checkoutPayload(args: IyzicoArgs, target: CheckoutTarget): Record<string, unknown> {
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

function callbackUrl(args: IyzicoArgs): string {
  if (!args.callbackUrl) throw new PaymentError("INVALID_INPUT", "iyzico callback URL is not set")
  return args.callbackUrl
}
