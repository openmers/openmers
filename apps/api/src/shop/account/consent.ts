import { contract } from "@openmers/contract"
import {
  confirmEmail,
  customerConsent,
  hasWhatsappConnection,
  recordConsent,
  recordWhatsappConsent,
  unsubscribe,
  whatsappConsent,
} from "@openmers/core"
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
    const { platform, ctx } = context
    const [mail, writes, chat] = await Promise.all([
      customerConsent(platform, customer.id),
      hasWhatsappConnection(platform, ctx.channel.id),
      whatsappConsent(platform, customer.id),
    ])
    const whatsapp = writes ? { granted: chat?.granted === true, phone: chat?.phone ?? "" } : null
    return c.json({ marketingEmail: mail?.granted === true, whatsapp }, 200)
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
  .post("/setWhatsapp", shopInput(consent.setWhatsapp), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const { granted, phone: typed = "" } = c.req.valid("json")
    const known = await whatsappConsent(context.platform, customer.id)
    const phone = typed.replace(/[\s().-]/g, "") || (known?.phone ?? "")
    await recordWhatsappConsent(context.ctx, {
      customerId: customer.id,
      granted,
      phone,
      source: "account",
    })
    return c.json({ granted, phone }, 200)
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
