import { ANONYMOUS_ACTOR } from "../../../ctx"
import { hmacHex } from "../../apps"
import { automationSetup } from "../../automations/__testing__/setup"
import { recordWhatsappConsent } from "../../customers"
import { NOW, one } from "../../notify/__testing__/notifyHarness"
import { connectWhatsapp, receiveWhatsapp } from "../index"
import { FAKE_KEY, FAKE_URL, fakeWhatsapp } from "./fakeServer"

export const numberOf = (n: number) => `+90555111000${n}`

/** A shop with subscribers to its mail and an OpenWA server it can be connected to. */
export async function whatsappSetup(getDb: Parameters<typeof automationSetup>[0], customers = 2) {
  const t = await automationSetup(getDb, customers)
  const server = fakeWhatsapp()
  // `on` of the setup reads the same object, so its automations reach the server too.
  Object.assign(t.platform, {
    outside: server.outside,
    secrets: { kek: "test-kek" },
  })
  const platform = t.platform
  const ctx = { platform, channelId: t.channelId, now: NOW, actor: ANONYMOUS_ACTOR }
  const id = (n: number) =>
    Number(one(t.db, `SELECT id FROM customers WHERE public_id = 'cus_mail${n}'`))
  const connect = (key = FAKE_KEY, url = `${FAKE_URL}/`) =>
    connectWhatsapp(ctx, { url, key, shopUrl: "https://shop.example" })
  const agree = (n: number, now = NOW, granted = true) =>
    recordWhatsappConsent(
      { platform, now, requestId: "" },
      { customerId: id(n), granted, phone: numberOf(n), source: "account" },
    )
  /** The server reports what somebody wrote. */
  const write = async (
    from: string,
    body: string,
    secret = server.state.hooks[0]?.secret ?? "",
  ) => {
    const raw = JSON.stringify({ event: "message.received", data: { from, body } })
    const channel = String(server.state.hooks[0]?.url.split("/").at(-1))
    const signature = `sha256=${await hmacHex(secret, raw)}`
    return receiveWhatsapp({ platform, now: NOW, requestId: "" }, { channel, raw, signature })
  }
  return { ...t, ctx, server: server.state, id, connect, agree, write }
}
