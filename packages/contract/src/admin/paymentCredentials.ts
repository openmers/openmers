import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"

// Provider credentials live in the encrypted vault, shared by every channel, and are write-only:
// no procedure ever returns a value. Closed to the chat agent (see `agentExempt.ts`).

const handlerCode = z.string().trim().min(1).max(100)

/** `admin.paymentCredentials.get`: which credentials a handler needs and whether each is stored. */
export const adminPaymentCredentialsGet = adminProcedure("settings:read")
  .input(z.object({ handlerCode }))
  .output(
    z.object({
      /** `false`: the server has no encryption key, so nothing can be stored. */
      vaultReady: z.boolean(),
      fields: z.array(z.object({ name: z.string(), isSet: z.boolean() })),
    }),
  )

/** `admin.paymentCredentials.set`: stores or replaces one credential. */
export const adminPaymentCredentialsSet = adminProcedure("settings:write")
  .input(
    z.object({
      handlerCode,
      name: z.string().min(1).max(100),
      value: z.string().trim().min(1).max(500),
    }),
  )
  .output(z.object({ ok: z.literal(true) }))

export const adminPaymentCredentials = {
  get: adminPaymentCredentialsGet,
  set: adminPaymentCredentialsSet,
}
