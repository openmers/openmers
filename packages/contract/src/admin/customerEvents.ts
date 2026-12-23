import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { customerEventsSchema } from "../shared/customerEvents"

/** `admin.customerEvents.*`: measuring codes the storefront runs, per channel. */
export const adminCustomerEvents = {
  get: adminProcedure("settings:read")
    .meta(
      agentTool({
        risk: "read",
        summary: "Read the channel's pixels and whether it asks consent.",
      }),
    )
    .input(z.object({}))
    .output(customerEventsSchema),
  /** Replaces the whole list. */
  update: adminProcedure("settings:write")
    .meta(
      agentTool({
        risk: "destructive",
        summary:
          "Replace the channel's pixels. kind google takes a G- or AW- tag, meta the pixel number, custom JavaScript that calls analytics.subscribe(event, callback) with page_viewed, product_viewed, collection_viewed, search_submitted, product_added_to_cart, cart_viewed, checkout_started, checkout_completed or all_events.",
      }),
    )
    .input(customerEventsSchema)
    .output(customerEventsSchema),
}
