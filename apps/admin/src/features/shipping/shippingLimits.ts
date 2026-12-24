import { m } from "../../paraglide/messages.js"
import type { FieldErrors, ShippingFormValues, ShippingMethodDetail } from "./shippingForm"

type Limits = { postalCodes?: string[]; minOrder?: number }

/** Limits of a method as form text; empty when it has none or an app decides. */
export function limitsToForm({ checkerCode, checkerArgs }: ShippingMethodDetail) {
  const args = (checkerCode === "limits" ? (checkerArgs ?? {}) : {}) as Limits
  return {
    postalCodes: (args.postalCodes ?? []).join(", "),
    minOrder: args.minOrder === undefined ? "" : String(args.minOrder),
  }
}

/** Form text → `checkerCode` + `checkerArgs`; both `null` when limits it `had` are gone. */
export function parseLimits(values: ShippingFormValues, errors: FieldErrors, had: boolean) {
  const postalCodes = values.postalCodes
    .split(/[,;\n]+/)
    .map((code) => code.trim())
    .filter(Boolean)
  const minOrder = values.minOrder === "" ? undefined : Number(values.minOrder)
  if (!postalCodes.every((code) => /^[^*]{1,19}\*?$/.test(code)) || postalCodes.length > 500) {
    errors.limits = m.write_postal_codes_like_34122_or_341_for()
  } else if (minOrder !== undefined && !(Number.isInteger(minOrder) && minOrder >= 0)) {
    errors.limits = m.the_least_order_amount_is_not_a_valid()
  }
  if (postalCodes.length === 0 && minOrder === undefined) {
    return had ? { checkerCode: null, checkerArgs: null } : {}
  }
  return {
    checkerCode: "limits",
    checkerArgs: {
      ...(postalCodes.length > 0 ? { postalCodes } : {}),
      ...(minOrder === undefined ? {} : { minOrder }),
    },
  }
}
