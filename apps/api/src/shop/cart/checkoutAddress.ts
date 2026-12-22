import { RpcError } from "@openmers/contract"
import {
  type CustomerAddress,
  type Db,
  getCheckoutFields,
  missingRequiredCheckoutFields,
  parseAddress,
  stripHiddenCheckoutFields,
} from "@openmers/core"

/** One tax number serves both addresses of an order; the buyer types it once. */
export function shareTaxId(a: Record<string, unknown>, b: Record<string, unknown> | undefined) {
  return !a.taxId && b?.taxId && a.country === b.country ? { ...a, taxId: b.taxId } : a
}

/** Channel checkout field rules: hidden keys are stripped, required keys must be present. */
export async function channelAddressChecker(db: Db, channelId: number) {
  const fields = await getCheckoutFields(db, channelId)
  return (raw: Record<string, unknown>): CustomerAddress => {
    const parsed = parseAddress(stripHiddenCheckoutFields(raw, fields))
    const missing = missingRequiredCheckoutFields(parsed, fields)
    if (missing.length > 0) {
      throw new RpcError("INVALID_INPUT", {
        message: `required checkout field missing: ${missing.join(", ")}`,
      })
    }
    return parsed
  }
}
