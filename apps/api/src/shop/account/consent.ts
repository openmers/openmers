import { contract } from "@openmers/contract"
import {
  confirmEmail,
  customerConsent,
  hasWhatsappConnection,
  type PhoneChannel,
  phoneConsent,
  recordConsent,
  recordPhoneConsent,
  unsubscribe,
} from "@openmers/core"
import { Hono } from "hono"
import { readySmsApp } from "../../admin/storeApps/sms"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { requireCustomer } from "./requireCustomer"

const consent = contract.shop.account.consent

async function setPhoneConsent(
  context: ApiContext,
  channel: PhoneChannel,
  { granted, phone: typed = "" }: { granted: boolean; phone?: string },
) {
  const customer = requireCustomer(context)
  const known = await phoneConsent(context.platform, customer.id, channel)
  const phone = typed.replace(/[\s().-]/g, "") || (known?.phone ?? "")
  const source = "account" as const
  await recordPhoneConsent(context.ctx, {
    customerId: customer.id,
    channel,
    granted,
    phone,
    source,
  })
  return { granted, phone }
}

/**
 * Marketing e-mail consent (`/rpc/shop/account/consent/*`): `get`/`set` act on the session customer
 * only; `confirm` is public and takes the token of a confirmation mail; `unsubscribe` is public and answers `ok` for every token so it never reveals an account.
 */
export const consentRoutes = new Hono<RpcEnv>()
  .post("/get", async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const { platform, ctx } = context
    const [mail, writes, chat, smsApp, sms] = await Promise.all([
      customerConsent(platform, customer.id),
      hasWhatsappConnection(platform, ctx.channel.id),
      phoneConsent(platform, customer.id, "whatsapp"),
      readySmsApp(platform),
      phoneConsent(platform, customer.id, "sms"),
    ])
    const said = (consent: typeof chat) => ({
      granted: consent?.granted === true,
      phone: consent?.phone ?? "",
    })
    const whatsapp = writes ? said(chat) : null
    return c.json(
      { marketingEmail: mail?.granted === true, whatsapp, sms: smsApp ? said(sms) : null },
      200,
    )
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
  .post("/setWhatsapp", shopInput(consent.setWhatsapp), async (c) =>
    c.json(await setPhoneConsent(c.var.rpc, "whatsapp", c.req.valid("json")), 200),
  )
  .post("/setSms", shopInput(consent.setSms), async (c) =>
    c.json(await setPhoneConsent(c.var.rpc, "sms", c.req.valid("json")), 200),
  )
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
