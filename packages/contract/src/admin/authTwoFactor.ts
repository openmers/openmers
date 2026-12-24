import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"

const ok = z.object({ ok: z.literal(true) })
const password = z.object({ currentPassword: z.string().min(1).max(128) })
const code = z.string().trim().min(6).max(20)

/**
 * Two-step sign-in of the signed-in admin's own account (authenticator app + recovery codes). A wrong
 * password or code is `INVALID_INPUT`.
 */
export const adminTwoFactor = {
  /** Second step after `login`; `code` is the app's six digits or a recovery code. */
  twoFactorVerify: adminProcedure("public")
    .input(z.object({ code, trustDevice: z.boolean().optional() }))
    .output(ok),
  twoFactorStatus: adminProcedure("session").output(z.object({ enabled: z.boolean() })),
  /** Creates a secret that is not in force until `twoFactorConfirm`; shown once. */
  twoFactorStart: adminProcedure("session")
    .input(password)
    .output(z.object({ uri: z.string(), recoveryCodes: z.array(z.string()) })),
  twoFactorConfirm: adminProcedure("session").input(z.object({ code })).output(ok),
  twoFactorStop: adminProcedure("session").input(password).output(ok),
  /** Replaces the recovery codes; the old ones stop working. */
  twoFactorCodes: adminProcedure("session")
    .input(password)
    .output(z.object({ recoveryCodes: z.array(z.string()) })),
}
