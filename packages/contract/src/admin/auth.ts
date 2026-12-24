import { z } from "zod"
import { adminProcedure } from "../shared/adminProcedure"
import { agentTool } from "../shared/agentTool"
import { LOCALES } from "../shared/locales"
import { adminTwoFactor } from "./authTwoFactor"

// Password limits: the minimum is Better Auth's default (8), the maximum caps hashing cost.
export const adminPasswordSchema = z.string().min(8).max(128)
export const adminEmailSchema = z.email().max(254)

const okOutput = z.object({ ok: z.literal(true) })

function isTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

/** Setup step 2: default channel currency (ISO 4217), language (BCP 47 short) and timezone (IANA). */
const setupStoreSchema = z.object({
  /** Shown to shoppers: storefront header, page titles and e-mails. */
  name: z.string().trim().min(1).max(100).optional(),
  currency: z.string().regex(/^[A-Z]{3}$/),
  lang: z.string().regex(/^[a-z]{2,3}(-[A-Z]{2})?$/),
  timezone: z.string().max(64).refine(isTimeZone, "unknown timezone"),
  /** Setup step 3 tax preset country (ISO 3166-1 alpha-2). */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  pricesIncludeTax: z.boolean().optional(),
})

/**
 * `admin.setup.create`: first admin (`SuperAdmin`) + setup lock; only open before setup is done.
 * `store` sets the default channel's name, currency, language and timezone (defaults USD, en, UTC).
 * The returned id is a `public_id` with the `adm_` prefix.
 */
export const adminSetupCreate = adminProcedure("public")
  .input(
    z.object({
      name: z.string().trim().min(1).max(100),
      email: adminEmailSchema,
      password: adminPasswordSchema,
      store: setupStoreSchema.optional(),
    }),
  )
  .output(z.object({ ok: z.literal(true), adminId: z.string() }))

/** Preset countries for the setup form's Country select; public because setup runs before login. */
export const adminSetupTaxCountries = adminProcedure("public").output(
  z.object({
    taxCountries: z.array(z.object({ country: z.string(), pricesIncludeTax: z.boolean() })),
  }),
)

/** `admin.auth.login`: email + password; cookie `om_a`. The error response does not reveal whether the account exists. */
export const adminAuthLogin = adminProcedure("public")
  .input(z.object({ email: adminEmailSchema, password: adminPasswordSchema }))
  .output(
    okOutput.extend({
      /** The password was right but no session exists yet: `twoFactorVerify` finishes the sign-in. */
      twoFactor: z.boolean().optional(),
    }),
  )

/** `admin.auth.logout`: deletes the session row and clears the cookie; returns `ok` even without a session. */
export const adminAuthLogout = adminProcedure("public").output(okOutput)

/**
 * `admin.auth.acceptInvite`: public; the invite token and the first password. Unknown, expired and
 * used tokens get the same error (no token state is disclosed).
 */
export const adminAuthAcceptInvite = adminProcedure("public")
  .input(z.object({ token: z.string().min(1).max(2048), password: adminPasswordSchema }))
  .output(okOutput)

/**
 * `admin.auth.changePassword`: session only (machine keys are refused). A wrong current password is
 * `INVALID_INPUT`; on success every session of the admin ends and a fresh one is set for the caller.
 */
export const adminAuthChangePassword = adminProcedure("session")
  .input(
    z.object({ currentPassword: z.string().min(1).max(128), newPassword: adminPasswordSchema }),
  )
  .output(okOutput)

/**
 * `admin.auth.changeEmail`: session only; the admin's own sign-in address. A wrong current password is
 * `INVALID_INPUT`, an address another admin uses is `CONFLICT`. The old address gets a notice.
 */
export const adminAuthChangeEmail = adminProcedure("session")
  .input(z.object({ currentPassword: z.string().min(1).max(128), email: adminEmailSchema }))
  .output(okOutput)

/** `admin.auth.changeLanguage`: session only; the language this admin sees the panel in. */
export const adminAuthChangeLanguage = adminProcedure("session")
  .meta(
    agentTool({
      risk: "write",
      summary:
        "Change the language the signed-in admin sees the panel in (en, tr or ar). It shows once the page is reloaded; the shop and its content stay as they are.",
    }),
  )
  .input(z.object({ lang: z.enum(LOCALES) }))
  .output(okOutput)

/**
 * `admin.auth.requestPasswordReset`: public; mails a one-hour reset link to an active admin. The
 * response is the same for unknown, invited and suspended accounts (no account enumeration).
 */
export const adminAuthRequestPasswordReset = adminProcedure("public")
  .input(z.object({ email: adminEmailSchema }))
  .output(okOutput)

/**
 * `admin.auth.resetPassword`: public; the reset token and the new password. Unknown, expired and used
 * tokens get the same error; success ends every session of the admin.
 */
export const adminAuthResetPassword = adminProcedure("public")
  .input(z.object({ token: z.string().min(1).max(2048), password: adminPasswordSchema }))
  .output(okOutput)

/** `admin.auth.*` router entry. */
export const adminAuth = {
  login: adminAuthLogin,
  logout: adminAuthLogout,
  acceptInvite: adminAuthAcceptInvite,
  changePassword: adminAuthChangePassword,
  changeEmail: adminAuthChangeEmail,
  changeLanguage: adminAuthChangeLanguage,
  requestPasswordReset: adminAuthRequestPasswordReset,
  resetPassword: adminAuthResetPassword,
  ...adminTwoFactor,
}

/** `admin.me`: the session's admin, their permissions and the channel timezone. No internal id is returned. */
export const adminMe = adminProcedure("session").output(
  z.object({
    admin: z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      /** Language chosen for the panel; `null` until then. */
      lang: z.string().nullable(),
    }),
    permissions: z.array(z.string()),
    /** Subset of `permissions` held on all channels; installation-wide settings need these. */
    globalPermissions: z.array(z.string()),
    /** IANA zone of the request channel; the dashboard cuts "today" on it. */
    timezone: z.string(),
    /** Content languages: the request channel's default first, then every other one in use. */
    languages: z.array(z.string()),
    /** Address of the shop; `null` when neither a domain nor a public address is set. */
    storefrontUrl: z.string().nullable(),
  }),
)
