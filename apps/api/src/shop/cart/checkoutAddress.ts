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

/** Parts of a street address the shop may ask buyers for; a pickup place has what it has. */
const STREET = new Set(["addressLine2", "district", "state", "region", "postalCode"])

/**
 * Channel checkout field rules: hidden keys are stripped, required keys must be present. With
 * `collected` the address is a pickup place's, so only what is asked about the buyer counts.
 */
export async function channelAddressChecker(db: Db, channelId: number) {
  const fields = await getCheckoutFields(db, channelId)
  return (raw: Record<string, unknown>, collected = false): CustomerAddress => {
    const parsed = parseAddress(stripHiddenCheckoutFields(raw, fields))
    const missing = missingRequiredCheckoutFields(parsed, fields).filter(
      (name) => !(collected && STREET.has(name)),
    )
    if (missing.length > 0) {
      throw new RpcError("INVALID_INPUT", {
        message: `required checkout field missing: ${missing.join(", ")}`,
      })
    }
    return parsed
  }
}
