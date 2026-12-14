import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Store address and logo of the request channel, printed on documents and in the e-mail layout.
// The logo is a public image already in the media library; empty values print nothing.

const storeAddress = z.string().trim().max(1000)
const logoMediaId = z.string().trim().min(1).max(64).nullable()

export const storeSettingsSchema = z.object({
  address: storeAddress,
  logoMediaId,
  /** Public URL of the logo; null when unset or no longer a usable library image. */
  logoUrl: z.string().nullable(),
})

export const adminStoreSettingsGet = adminProcedure("settings:read")
  .meta(agentTool({ risk: "read", summary: "Read the store address and logo." }))
  .output(storeSettingsSchema)

export const adminStoreSettingsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set the store address and/or logo (a public image id from the media library, null clears it).",
    }),
  )
  .input(z.object({ address: storeAddress.optional(), logoMediaId: logoMediaId.optional() }))
  .output(storeSettingsSchema)

export const adminStore = {
  settings: { get: adminStoreSettingsGet, update: adminStoreSettingsUpdate },
}
