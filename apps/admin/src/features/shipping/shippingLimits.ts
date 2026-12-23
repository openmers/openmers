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
    errors.limits = "Write postal codes like 34122, or 341* for all that start with 341."
  } else if (minOrder !== undefined && !(Number.isInteger(minOrder) && minOrder >= 0)) {
    errors.limits = "The least order amount is not a valid amount."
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
