import { contract, RpcError } from "@openmers/contract"
import { hasSecret, isDemoMode, PAYMENT_HANDLERS, setSecret } from "@openmers/core"
import { Hono } from "hono"
import { providerSecret } from "../../commerce/providerHandler"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { auditActorOf } from "../auditActor"
import { assertGlobalAccess } from "../globalAccess"

const get = fromContract(contract.admin.paymentCredentials.get)
const set = fromContract(contract.admin.paymentCredentials.set)

const credentialsOf = (handlerCode: string) =>
  PAYMENT_HANDLERS.get(handlerCode)?.form.credentials ?? []

/** Admin payment provider credentials (`/rpc/admin/paymentCredentials/*`); values are write-only. */
export const paymentCredentialsRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { platform } = c.var.rpc
    const { handlerCode } = c.req.valid("json")
    const fields = await Promise.all(
      credentialsOf(handlerCode).map(async ({ name }) => ({
        name,
        isSet: await hasSecret(platform, providerSecret(handlerCode, name)),
      })),
    )
    return c.json({ vaultReady: !isDemoMode(platform), fields }, 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    // One set of credentials serves every channel.
    assertGlobalAccess(c.var.rpc, contract.admin.paymentCredentials.set)
    const { handlerCode, name, value } = c.req.valid("json")
    if (!credentialsOf(handlerCode).some((credential) => credential.name === name)) {
      throw new RpcError("INVALID_INPUT", { message: "unknown payment credential" })
    }
    if (isDemoMode(platform)) {
      throw new RpcError("CONFLICT", { message: "OPENMERS_KEK is not set on the server" })
    }
    await setSecret(
      platform,
      providerSecret(handlerCode, name),
      value,
      now,
      auditActorOf(ctx.actor),
    )
    return c.json({ ok: true as const }, 200)
  })
