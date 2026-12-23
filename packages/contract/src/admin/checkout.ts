import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { checkoutFieldsPatchSchema, checkoutFieldsSchema } from "../shared/checkoutFields"
import { checkoutOptionsSchema } from "../shared/checkoutOptions"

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

const adminCheckoutOptionsGet = adminProcedure("settings:read")
  .meta(
    agentTool({
      risk: "read",
      summary: "Read this channel's tipping, order number and quantity limit settings.",
    }),
  )
  .input(z.object({}))
  .output(checkoutOptionsSchema)

const adminCheckoutOptionsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set tips at checkout, the prefix, suffix and yearly restart of order numbers, and the most pieces of one item a cart may hold.",
    }),
  )
  .input(checkoutOptionsSchema.partial())
  .output(checkoutOptionsSchema)

export const adminCheckout = {
  options: { get: adminCheckoutOptionsGet, update: adminCheckoutOptionsUpdate },
  fields: { get: adminCheckoutFieldsGet, update: adminCheckoutFieldsUpdate },
}
