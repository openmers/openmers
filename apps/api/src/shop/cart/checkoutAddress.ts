import { RpcError } from "@openmers/contract"
import {
  type CustomerAddress,
  type Db,
  getCheckoutFields,
  missingRequiredCheckoutFields,
  parseAddress,
  stripHiddenCheckoutFields,
} from "@openmers/core"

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
