import { contract, RpcError } from "@openmers/contract"
import {
  auditStatement,
  canResendVerification,
  consumePasswordResetToken,
  requestPasswordReset,
  restorePasswordResetToken,
  retireOpenResetTokens,
} from "@openmers/core"
import { customers, sessions } from "@openmers/db"
import { isAPIError } from "better-auth/api"
import { hashPassword } from "better-auth/crypto"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { CART_COOKIE } from "../../auth/cartToken"
import { forwardSetCookies } from "../../auth/cookies"
import { setCredentialPassword } from "../../auth/password"
import type { RpcEnv } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { requireCustomer } from "./requireCustomer"

// Thin Better Auth wrappers; rate limiting is the Hono `login` bucket (`/auth/` path). The reset paths
// carry `/auth/` too, so they share that bucket; sign-in also has a per-address bucket.

const auth = contract.shop.account.auth
const ok = { ok: true as const }

/** Bucket key of the per-address sign-in limit: trimmed and lowercased so one address is one bucket. */
export function customerLoginEmailKey(email: string): string {
  return `customerLogin:email:${email.trim().toLowerCase()}`
}

/** Storefront reset page; only the configured origin is used, never a request header. */
function resetUrl(publicUrl: string): string {
  return `${publicUrl.replace(/\/+$/, "")}/account/reset`
}

/**
 * Shop account auth (`/rpc/shop/account/auth/*`).
 * - `signUp`: always `ok` (Better Auth answers an existing email generically); the mail is an outbox row.
 * - `signIn`: wrong password, unknown email and unverified account all get the same `UNAUTHENTICATED`.
 * - `resendVerification`: always `ok`; core caps real unverified accounts (1/min, 5/day).
 * - `requestPasswordReset`: always `ok`;a missing account writes nothing (no enumeration).
 * - `confirmPasswordReset`: the core token is single use; the new password goes through Better Auth.
 * - `changePassword`: session only; Better Auth checks the current password, ends every session of the
 *   account and sets a fresh cookie for the caller; then an audit row (no secrets).
 */
export const authRoutes = new Hono<RpcEnv>()
  .post("/signUp", shopInput(auth.signUp), async (c) => {
    const input = c.req.valid("json")
    const body = { email: input.email, password: input.password, name: input.name ?? "" }
    try {
      await c.var.rpc.customerAuth.api.signUpEmail({
        body,
        headers: c.var.rpc.reqHeaders,
        // `onExistingUserSignUp` only gets the request; it reads the new password from this body.
        request: new Request(c.req.url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      })
    } catch (error) {
      if (isAPIError(error)) throw new RpcError("INVALID_INPUT")
      throw error
    }
    return c.json(ok, 200)
  })
  .post("/verifyEmail", shopInput(auth.verifyEmail), async (c) => {
    try {
      await c.var.rpc.customerAuth.api.verifyEmail({
        query: { token: c.req.valid("json").token },
        headers: c.var.rpc.reqHeaders,
        // The verification hook links the customer to the request channel.
        request: c.req.raw,
      })
    } catch (error) {
      if (isAPIError(error)) throw new RpcError("INVALID_INPUT")
      throw error
    }
    return c.json(ok, 200)
  })
  .post("/resendVerification", shopInput(auth.resendVerification), async (c) => {
    const context = c.var.rpc
    const email = c.req.valid("json").email
    // Over budget answers like a send: an error would tell an unverified account from a missing one.
    if (await canResendVerification(context.ctx.platform, email, context.ctx.now)) {
      try {
        // No session headers: the email-only path answers unknown and verified addresses generically.
        await context.customerAuth.api.sendVerificationEmail({ body: { email } })
      } catch (error) {
        if (!isAPIError(error)) throw error
      }
    }
    return c.json(ok, 200)
  })
  .post("/signIn", shopInput(auth.signIn), async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    // Second limit on top of the per-client one: the same address from many IPs. Counted for every
    // address alike, so a refusal says nothing about whether the account exists.
    const limit = await context.platform.rateLimit(customerLoginEmailKey(input.email))
    if (!limit.ok) throw new RpcError("RATE_LIMITED")
    let headers: Headers
    try {
      ;({ headers } = await context.customerAuth.api.signInEmail({
        body: { email: input.email, password: input.password },
        headers: context.reqHeaders,
        returnHeaders: true,
      }))
    } catch (error) {
      if (isAPIError(error)) throw new RpcError("UNAUTHENTICATED")
      throw error
    }
    forwardSetCookies(headers, context.resHeaders, context.https)
    return c.json(ok, 200)
  })
  .post("/signOut", async (c) => {
    const context = c.var.rpc
    try {
      const { headers } = await context.customerAuth.api.signOut({
        headers: context.reqHeaders,
        returnHeaders: true,
      })
      forwardSetCookies(headers, context.resHeaders, context.https)
    } catch (error) {
      if (!isAPIError(error)) throw error
    }
    // the cart cookie names the customer's cart; it must not outlive the session on this device
    context.resHeaders?.append(
      "set-cookie",
      `${CART_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`,
    )
    return c.json(ok, 200)
  })
  .post("/requestPasswordReset", shopInput(auth.requestPasswordReset), async (c) => {
    const context = c.var.rpc
    await requestPasswordReset(
      context.ctx.platform,
      {
        email: c.req.valid("json").email,
        requestId: context.ctx.requestId,
        ...(context.publicUrl ? { resetUrl: resetUrl(context.publicUrl) } : {}),
      },
      context.ctx.now,
    )
    return c.json(ok, 200)
  })
  .post("/confirmPasswordReset", shopInput(auth.confirmPasswordReset), async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const result = await consumePasswordResetToken(
      context.ctx.platform,
      input.token,
      context.ctx.now,
    )
    if (!result.ok) throw new RpcError("INVALID_INPUT", { message: "invalid or expired token" })

    try {
      await setCredentialPassword(
        context.customerAuth,
        String(result.userId),
        await hashPassword(input.password),
      )
    } catch (error) {
      // The password was not written, so the link must stay usable for a retry.
      await restorePasswordResetToken(context.ctx.platform, input.token, context.ctx.now)
      throw error
    }
    const { platform, now, requestId, channel } = context.ctx
    const [customer] = await platform.db
      .select({ publicId: customers.publicId })
      .from(customers)
      .where(eq(customers.userId, result.userId))
      .limit(1)
    // A password change ends every other session; the WebView can sign in again with the new one.
    // Sessions have no secondary storage, so a plain delete shares the audit row's batch.
    await platform.atomic([
      platform.db.delete(sessions).where(eq(sessions.userId, result.userId)).toSQL(),
      auditStatement(
        platform.db,
        {
          actor: { type: "system" },
          action: "customers:reset_password",
          entityType: "customer",
          entityPublicId: customer?.publicId,
          channelId: channel.id,
          requestId,
        },
        now,
      ),
    ])
    return c.json(ok, 200)
  })
  .post("/changePassword", shopInput(auth.changePassword), async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    const customer = requireCustomer(context)
    let headers: Headers
    let userId: number
    try {
      const changed = await context.customerAuth.api.changePassword({
        body: {
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
          revokeOtherSessions: true,
        },
        headers: context.reqHeaders,
        returnHeaders: true,
      })
      headers = changed.headers
      userId = Number(changed.response.user.id)
    } catch (error) {
      if (isAPIError(error)) {
        throw new RpcError("INVALID_INPUT", { message: "current password is incorrect" })
      }
      throw error
    }
    forwardSetCookies(headers, context.resHeaders, context.https)
    const { platform, now, requestId, channel } = context.ctx
    await platform.atomic([
      // A reset link mailed before the change must not set the password afterwards.
      retireOpenResetTokens(platform.db, userId, now),
      auditStatement(
        platform.db,
        {
          // Audit actors have no customer type; the entity names the account that changed.
          actor: { type: "system" },
          action: "customers:change_password",
          entityType: "customer",
          entityPublicId: customer.publicId,
          channelId: channel.id,
          requestId,
        },
        now,
      ),
    ])
    return c.json(ok, 200)
  })
