import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { shopAddressInput } from "../shop/account"

/** Whole new address; amounts and tax stay as paid, so the country cannot change. */
export const adminOrdersSetShippingAddress = adminProcedure("orders:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Replace the shipping address of an open order that is not fully shipped. Send the whole address; the country cannot change and amounts are not recalculated.",
    }),
  )
  .input(z.object({ id: z.string().min(1).max(64), address: shopAddressInput }))
  .output(z.object({ ok: z.literal(true) }))
