import type { MessageBlock } from "@openmers/contract/messageBlocks"
import { ANONYMOUS_ACTOR } from "../../../ctx"
import { hmacHex } from "../../apps"
import { automationSetup } from "../../automations/__testing__/setup"
import { recordPhoneConsent } from "../../customers"
import { NOW, one } from "../../notify/__testing__/notifyHarness"
import { connectWhatsapp, receiveWhatsapp, submitWhatsapp, type WhatsappKeys } from "../index"
import { FAKE_KEYS, fakeMeta } from "./fakeMeta"

export const numberOf = (n: number) => `+90555111000${n}`

/** A shop with subscribers to its mail and a Meta app it can be connected to. */
export async function whatsappSetup(getDb: Parameters<typeof automationSetup>[0], customers = 2) {
  const t = await automationSetup(getDb, customers)
  const meta = fakeMeta()
  // `on` of the setup reads the same object, so its automations reach Meta too.
  Object.assign(t.platform, {
    outside: meta.outside,
    secrets: { kek: "test-kek" },
  })
  const platform = t.platform
  const ctx = { platform, channelId: t.channelId, now: NOW, actor: ANONYMOUS_ACTOR }
  const id = (n: number) =>
    Number(one(t.db, `SELECT id FROM customers WHERE public_id = 'cus_mail${n}'`))
  const connect = (keys: Partial<WhatsappKeys> = {}) =>
    connectWhatsapp(ctx, { ...FAKE_KEYS, ...keys, shopUrl: "https://shop.example" })
  const submit = (blocks: readonly MessageBlock[]) => submitWhatsapp(ctx, blocks, t.delivery.urls)
  const agree = (n: number, now = NOW, granted = true) =>
    recordPhoneConsent(
      { platform, now, requestId: "" },
      { channel: "whatsapp", customerId: id(n), granted, phone: numberOf(n), source: "account" },
    )
  const hook = () => String(meta.state.hook?.override_callback_uri.split("/").at(-1))
  /** Meta reports something about the number. */
  const report = async (value: object, secret = FAKE_KEYS.appSecret) => {
    const metadata = { phone_number_id: FAKE_KEYS.phoneId }
    const changes = [{ field: "messages", value: { metadata, ...value } }]
    const raw = JSON.stringify({ object: "whatsapp_business_account", entry: [{ changes }] })
    const signature = `sha256=${await hmacHex(secret, raw)}`
    return receiveWhatsapp(
      { platform, now: NOW, requestId: "" },
      { channel: hook(), raw, signature },
    )
  }
  const write = (n: number, body: string, secret?: string) =>
    report({ messages: [{ from: numberOf(n).slice(1), type: "text", text: { body } }] }, secret)
  return { ...t, ctx, meta: meta.state, id, connect, submit, agree, report, write, hook }
}
