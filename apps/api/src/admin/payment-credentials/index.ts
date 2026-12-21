import { contract, RpcError } from "@openmers/contract"
import { hasSecret, isDemoMode, setSecret } from "@openmers/core"
import { Hono } from "hono"
import { PROVIDER_SECRETS } from "../../commerce/providerSecrets"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { auditActorOf } from "../auditActor"
import { assertGlobalAccess } from "../globalAccess"

const get = fromContract(contract.admin.paymentCredentials.get)
const set = fromContract(contract.admin.paymentCredentials.set)

/** Own keys only, so a name such as `constructor` is never taken for a credential. */
const own = <T>(record: Readonly<Record<string, T>>, key: string): T | undefined =>
  Object.hasOwn(record, key) ? record[key] : undefined

/** Admin payment provider credentials (`/rpc/admin/paymentCredentials/*`); values are write-only. */
export const paymentCredentialsRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { platform } = c.var.rpc
    const secrets = own(PROVIDER_SECRETS, c.req.valid("json").handlerCode) ?? {}
    const fields = await Promise.all(
      Object.entries(secrets).map(async ([name, ref]) => ({
        name,
        isSet: await hasSecret(platform, ref),
      })),
    )
    return c.json({ vaultReady: !isDemoMode(platform), fields }, 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const { platform, ctx, now } = c.var.rpc
    // One set of credentials serves every channel.
    assertGlobalAccess(c.var.rpc, contract.admin.paymentCredentials.set)
    const { handlerCode, name, value } = c.req.valid("json")
    const ref = own(own(PROVIDER_SECRETS, handlerCode) ?? {}, name)
    if (!ref) throw new RpcError("INVALID_INPUT", { message: "unknown payment credential" })
    if (isDemoMode(platform)) {
      throw new RpcError("CONFLICT", { message: "OPENMERS_KEK is not set on the server" })
    }
    await setSecret(platform, ref, value, now, auditActorOf(ctx.actor))
    return c.json({ ok: true as const }, 200)
  })
