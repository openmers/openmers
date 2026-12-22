import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"

// Store address, contact e-mail and logo of the request channel, printed on documents and in the e-mail layout.
// The logo is a public image already in the media library; empty values print nothing.

const storeAddress = z.string().trim().max(1000)
const contactEmail = z.union([z.literal(""), z.email().max(254)])
const logoMediaId = z.string().trim().min(1).max(64).nullable()

export const storeSettingsSchema = z.object({
  address: storeAddress,
  /** Replies to shop e-mails go here; "" = back to the sender address. */
  contactEmail,
  logoMediaId,
  /** Public URL of the logo; null when unset or no longer a usable library image. */
  logoUrl: z.string().nullable(),
})

export const adminStoreSettingsGet = adminProcedure("settings:read")
  .meta(agentTool({ risk: "read", summary: "Read the store address, contact e-mail and logo." }))
  .output(storeSettingsSchema)

export const adminStoreSettingsUpdate = adminProcedure("settings:write")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Set the store address, the contact e-mail that customer replies go to (empty clears it) and/or the logo (a public image id from the media library, null clears it).",
    }),
  )
  .input(
    z.object({
      address: storeAddress.optional(),
      contactEmail: contactEmail.optional(),
      logoMediaId: logoMediaId.optional(),
    }),
  )
  .output(storeSettingsSchema)

export const adminStore = {
  settings: { get: adminStoreSettingsGet, update: adminStoreSettingsUpdate },
}
