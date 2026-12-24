import { contract, RpcError } from "@openmers/contract"
import { auditStatement, forgetTrustedDevicesStatement } from "@openmers/core"
import { adminUsers } from "@openmers/db"
import { isAPIError } from "better-auth/api"
import { eq } from "drizzle-orm"
import { type Context, Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { setCookies } from "./setCookies"

const verify = fromContract(contract.admin.auth.twoFactorVerify)
const status = guardOf(contract.admin.auth.twoFactorStatus)
const start = fromContract(contract.admin.auth.twoFactorStart)
const confirm = fromContract(contract.admin.auth.twoFactorConfirm)
const stop = fromContract(contract.admin.auth.twoFactorStop)
const codes = fromContract(contract.admin.auth.twoFactorCodes)

const WRONG_CODE = new Set(["INVALID_CODE", "INVALID_BACKUP_CODE"])

/** A used-up or expired sign-in attempt is `UNAUTHENTICATED`: the client starts again with the password. */
function fail(error: unknown): never {
  if (!isAPIError(error)) throw error
  const code = String(error.body?.code ?? "")
  if (WRONG_CODE.has(code)) throw new RpcError("INVALID_INPUT", { message: "the code is wrong" })
  if (code === "INVALID_PASSWORD") {
    throw new RpcError("INVALID_INPUT", { message: "current password is incorrect" })
  }
  if (code === "ACCOUNT_TEMPORARILY_LOCKED") throw new RpcError("RATE_LIMITED")
  if (code === "TOTP_ALREADY_ENABLED") {
    throw new RpcError("CONFLICT", { message: "two-step sign-in is already on" })
  }
  throw new RpcError("UNAUTHENTICATED")
}

function adminOf(c: Context<RpcEnv>) {
  const { admin } = c.var.rpc
  // The guard fills the actor for "session" access; reaching here empty is a gate bug.
  if (!admin) throw new RpcError("UNAUTHENTICATED")
  return admin
}

function audit(c: Context<RpcEnv>, action: string) {
  const { platform, now, requestId, channel } = c.var.rpc.ctx
  const admin = adminOf(c)
  return auditStatement(
    platform.db,
    {
      actor: { type: "admin", id: admin.id },
      action,
      entityType: "admin_user",
      entityPublicId: admin.publicId,
      channelId: channel.id,
      requestId,
    },
    now,
  )
}

/** Name shown in the authenticator app, so several shops on one phone stay apart. */
function issuerOf(publicUrl: string | undefined): string {
  return publicUrl ? `Openmers ${new URL(publicUrl).hostname}` : "Openmers"
}

export const twoFactorRoutes = new Hono<RpcEnv>()
  .post("/twoFactorVerify", verify.guard, verify.input, async (c) => {
    const { code, trustDevice } = c.req.valid("json")
    const { adminAuth, reqHeaders } = c.var.rpc
    const digits = code.replace(/\s/g, "")
    const input = { headers: reqHeaders, returnHeaders: true } as const
    try {
      const { headers } = /^\d{6}$/.test(digits)
        ? await adminAuth.api.verifyTOTP({ ...input, body: { code: digits, trustDevice } })
        : await adminAuth.api.verifyBackupCode({ ...input, body: { code, trustDevice } })
      setCookies(c, headers)
    } catch (error) {
      fail(error)
    }
    return c.json({ ok: true as const }, 200)
  })
  .post("/twoFactorStatus", status, async (c) => {
    const [row] = await c.var.rpc.ctx.platform.db
      .select({ enabled: adminUsers.twoFactorEnabled })
      .from(adminUsers)
      .where(eq(adminUsers.id, adminOf(c).id))
    return c.json({ enabled: row?.enabled ?? false }, 200)
  })
  .post("/twoFactorStart", start.guard, start.input, async (c) => {
    try {
      const result = await c.var.rpc.adminAuth.api.enableTwoFactor({
        body: {
          password: c.req.valid("json").currentPassword,
          issuer: issuerOf(c.var.rpc.publicUrl),
          method: "totp",
        },
        headers: c.var.rpc.reqHeaders,
      })
      if (result.method !== "totp") throw new RpcError("INTERNAL")
      return c.json({ uri: result.totpURI, recoveryCodes: result.backupCodes }, 200)
    } catch (error) {
      return fail(error)
    }
  })
  .post("/twoFactorConfirm", confirm.guard, confirm.input, async (c) => {
    const code = c.req.valid("json").code.replace(/\s/g, "")
    try {
      const { headers } = await c.var.rpc.adminAuth.api.verifyTOTP({
        body: { code },
        headers: c.var.rpc.reqHeaders,
        returnHeaders: true,
      })
      setCookies(c, headers)
    } catch (error) {
      fail(error)
    }
    await c.var.rpc.ctx.platform.atomic([audit(c, "admins:two_factor_on")])
    return c.json({ ok: true as const }, 200)
  })
  .post("/twoFactorStop", stop.guard, stop.input, async (c) => {
    try {
      const { headers } = await c.var.rpc.adminAuth.api.disableTwoFactor({
        body: { password: c.req.valid("json").currentPassword },
        headers: c.var.rpc.reqHeaders,
        returnHeaders: true,
      })
      setCookies(c, headers)
    } catch (error) {
      fail(error)
    }
    const { platform } = c.var.rpc.ctx
    await platform.atomic([
      forgetTrustedDevicesStatement(platform.db, adminOf(c).id),
      audit(c, "admins:two_factor_off"),
    ])
    return c.json({ ok: true as const }, 200)
  })
  .post("/twoFactorCodes", codes.guard, codes.input, async (c) => {
    try {
      const { backupCodes } = await c.var.rpc.adminAuth.api.generateBackupCodes({
        body: { password: c.req.valid("json").currentPassword },
        headers: c.var.rpc.reqHeaders,
      })
      await c.var.rpc.ctx.platform.atomic([audit(c, "admins:two_factor_codes")])
      return c.json({ recoveryCodes: backupCodes }, 200)
    } catch (error) {
      return fail(error)
    }
  })
