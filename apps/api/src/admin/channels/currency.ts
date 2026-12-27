import { contract, RpcError } from "@openmers/contract"
import { changeCurrency, planCurrencyChange } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { targetChannelOr404 } from "./lookup"

const preview = fromContract(contract.admin.channels.previewCurrency)
const change = fromContract(contract.admin.channels.changeCurrency)

/** Another default currency: what it would change, and the change itself. */
export const currencyRoutes = new Hono<RpcEnv>()
  .post("/previewCurrency", preview.guard, preview.input, async (c) => {
    const { id, ...input } = c.req.valid("json")
    const { rpc } = c.var
    const channel = targetChannelOr404(rpc, contract.admin.channels.previewCurrency, id)
    return c.json(await planCurrencyChange({ ...rpc.ctx, channel }, input), 200)
  })
  .post("/changeCurrency", purgeShell, change.guard, change.input, async (c) => {
    const { id, ...input } = c.req.valid("json")
    const { rpc } = c.var
    const channel = targetChannelOr404(rpc, contract.admin.channels.changeCurrency, id)
    if (!(await changeCurrency({ ...rpc.ctx, channel }, input))) {
      throw new RpcError("CONFLICT", { message: "channel was changed elsewhere" })
    }
    rpc.invalidateChannels()
    rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, id, version: input.version + 1 }, 200)
  })
