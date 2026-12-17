import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { checkoutFieldsPatchSchema, checkoutFieldsSchema } from "../shared/checkoutFields"

// Checkout address field settings of the request channel: per field required, optional or hidden.

export const adminCheckoutFieldsGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary:
        "Read which checkout address fields are required, optional or hidden in this channel.",
    }),
  )
  .input(z.object({}))
  .output(checkoutFieldsSchema)

export const adminCheckoutFieldsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set checkout address fields (company, addressLine2, phone, district, state, postalCode) to required, optional or hidden for this channel.",
    }),
  )
  .input(checkoutFieldsPatchSchema)
  .output(checkoutFieldsSchema)

export const adminCheckout = {
  fields: { get: adminCheckoutFieldsGet, update: adminCheckoutFieldsUpdate },
}
