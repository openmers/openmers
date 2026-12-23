import { contract } from "@openmers/contract"
import { confirmEmail, customerConsent, recordConsent, unsubscribe } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { requireCustomer } from "./requireCustomer"

const consent = contract.shop.account.consent

/**
 * Marketing e-mail consent (`/rpc/shop/account/consent/*`): `get`/`set` act on the session customer
 * only; `confirm` is public and takes the token of a confirmation mail; `unsubscribe` is public and answers `ok` for every token so it never reveals an account.
 */
export const consentRoutes = new Hono<RpcEnv>()
  .post("/get", async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const current = await customerConsent(context.platform, customer.id)
    return c.json({ marketingEmail: current?.granted === true }, 200)
  })
  .post("/set", shopInput(consent.set), async (c) => {
    const customer = requireCustomer(c.var.rpc)
    const { marketingEmail } = c.req.valid("json")
    await recordConsent(c.var.rpc.ctx, {
      customerId: customer.id,
      granted: marketingEmail,
      source: "account",
    })
    return c.json({ marketingEmail }, 200)
  })
  .post("/unsubscribe", shopInput(consent.unsubscribe), async (c) => {
    const context = c.var.rpc
    const { token } = c.req.valid("json")
    await unsubscribe(context.ctx, context.unsubscribeSigner, token)
    return c.json({ ok: true as const }, 200)
  })
  .post("/confirm", shopInput(consent.confirm), async (c) => {
    const { ctx, confirmSigner } = c.var.rpc
    return c.json({ ok: await confirmEmail(ctx, confirmSigner, c.req.valid("json").token) }, 200)
  })
