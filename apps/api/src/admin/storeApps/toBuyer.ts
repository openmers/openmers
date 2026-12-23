import {
  type Channel,
  giveStoreCredit,
  type Platform,
  queueAppMessage,
  type StoreAppCode,
  setOrderInfo,
  textIn,
} from "@openmers/core"
import { z } from "zod"

const text = (max: number) => {
  const one = z.string().trim().min(1).max(max)
  return z.union([one, z.record(z.string().max(12), one)])
}
const order = z.string().min(1).max(64)

const infoSchema = z.strictObject({
  order,
  /** Replaces what this app wrote before; an empty list removes it. */
  info: z.array(z.strictObject({ label: text(100), value: z.string().trim().max(1000) })).max(20),
})

const mailSchema = z
  .strictObject({
    key: z.string().min(1).max(200),
    order: order.optional(),
    customer: z.string().min(1).max(64).optional(),
    subject: text(150),
    text: text(5000),
  })
  .refine((mail) => (mail.order === undefined) !== (mail.customer === undefined), {
    message: "name either an order or a customer",
  })

const creditSchema = z.strictObject({
  key: z.string().min(1).max(200),
  customer: z.string().min(1).max(64),
  /** Minor units of the shop's currency. */
  amount: z.number().int().min(1),
  reason: text(150),
})

export const BUYER_CALLS = new Set(["orderInfo.put", "mail.send", "credit.give"])

/**
 * What an app does for buyers: lines on their order, e-mails, store credit. Only to the buyer of an order or a customer of
 * the shop, never to an address, and only when the manifest a person reviewed says so. A draft shows what
 * it would send.
 */
export async function toBuyer(
  app: Pick<StoreAppCode, "key" | "draftId" | "manifest">,
  shop: {
    platform: Pick<Platform, "db" | "atomic" | "batch">
    now: number
    channel: Pick<Channel, "id" | "defaultLang" | "defaultCurrency" | "timezone">
  },
  call: string,
  raw: unknown,
): Promise<unknown> {
  const { platform, now, channel } = shop
  const draft = app.draftId !== 0
  const input = <T extends z.ZodType>(schema: T): z.output<T> => {
    const parsed = schema.safeParse(raw)
    if (parsed.success) return parsed.data
    const issue = parsed.error.issues[0]
    throw new Error(`invalid input: ${issue?.path.join(".") || "(root)"}: ${issue?.message}`)
  }
  if (call === "orderInfo.put") {
    if (!app.manifest.buyers.orderInfo)
      throw new Error('app.json needs "buyers": { "orderInfo": true }')
    const { order: orderPublicId, info } = input(infoSchema)
    const lines = info.map(({ label, value }) => ({
      label: textIn(label, [channel.defaultLang]),
      value,
    }))
    if (draft) return { saved: false, draft: true, lines }
    if (!(await setOrderInfo(platform, { orderPublicId, source: app.key, lines }, now))) {
      throw new Error(`no order ${orderPublicId}`)
    }
    return { saved: true }
  }
  if (call === "credit.give") {
    const allowed = app.manifest.buyers.credit
    if (!allowed) throw new Error('app.json needs "buyers": { "credit": { "dailyMax": 10000 } }')
    const { key, customer, amount, reason } = input(creditSchema)
    if (amount > allowed.dailyMax) throw new Error(`more than the daily limit, ${allowed.dailyMax}`)
    if (draft) return { given: false, draft: true, amount }
    await giveStoreCredit(platform, {
      app: app.key,
      key,
      customerId: customer,
      channelId: channel.id,
      currency: channel.defaultCurrency,
      amount,
      dailyMax: allowed.dailyMax,
      reason: textIn(reason, [channel.defaultLang]),
      now,
    })
    return { given: true, amount }
  }
  if (!app.manifest.buyers.mail) throw new Error('app.json needs "buyers": { "mail": true }')
  const mail = input(mailSchema)
  // shortcut: no daily limit per app; add one when an app floods its buyers.
  const read = await queueAppMessage(
    platform,
    {
      app: app.key,
      key: mail.key,
      to: mail.order ? { order: mail.order } : { customer: mail.customer ?? "" },
      channelId: channel.id,
      text: (lang) => ({
        subject: textIn(mail.subject, [lang, channel.defaultLang]),
        body: textIn(mail.text, [lang, channel.defaultLang]),
      }),
    },
    { now, dryRun: draft },
  )
  if (!read) throw new Error("there is no such buyer, or they have no address any more")
  return draft ? { queued: false, draft: true, ...read } : { queued: true }
}
