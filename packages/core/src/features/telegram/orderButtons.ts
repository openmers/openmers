import { fulfillments, orders } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { z } from "zod"
import { ANONYMOUS_ACTOR } from "../../ctx"
import { DomainError } from "../../errors"
import { errorReason } from "../../lib/errorReason"
import { escapeHtml } from "../../lib/html"
import { localeOf } from "../../lib/locale"
import { m } from "../../paraglide/messages.js"
import { deliverOrder, shipOrder } from "../fulfillment"
import { shopScene } from "../messages"
import { cancelOrder, transitionOrder } from "../orders"
import { type TelegramBot, telegramAudit, telegramChatsOf } from "./bot"
import { telegram } from "./client"
import { orderHtml } from "./orderValues"
import { sendTelegram, type TelegramButton } from "./send"
import type { TelegramPlatform, TelegramReply } from "./types"

type Locale = ReturnType<typeof localeOf>

/** `ask` stands before `cancel`, which gives money back. */
const STEPS = ["menu", "close", "ship", "deliver", "complete", "ask", "cancel"] as const
type Step = (typeof STEPS)[number]
type Action = Extract<Step, "ship" | "deliver" | "complete" | "cancel">

/** What Telegram tells about a button somebody pressed. */
export const tapSchema = z.object({
  id: z.string(),
  data: z.string(),
  from: z.object({ first_name: z.string().optional(), username: z.string().optional() }),
  message: z.object({
    message_id: z.number(),
    chat: z.object({ id: z.number() }),
    reply_markup: z
      .object({
        inline_keyboard: z.array(
          z.array(z.object({ text: z.string(), url: z.string().optional() })),
        ),
      })
      .optional(),
  }),
})
export type OrderTap = z.infer<typeof tapSchema>

/** How the money of a payment method is given back; read only when an order is cancelled. */
export type TelegramOrders = {
  requestId: string
  methods: () => Promise<Parameters<typeof cancelOrder>[1]["methodOf"]>
}

const press = (step: Step, order: string, text: string): TelegramButton => ({
  text,
  callback_data: `o:${step}:${order}`,
})

export const menuButton = (order: string, locale: Locale) =>
  press("menu", order, m.tg_change_status({}, { locale }))

const LABELS = {
  ship: m.tg_ship,
  deliver: m.tg_deliver,
  complete: m.tg_complete,
  ask: m.tg_cancel,
} as const
const DONE = {
  ship: m.tg_done_ship,
  deliver: m.tg_done_deliver,
  complete: m.tg_done_complete,
  cancel: m.tg_done_cancel,
} as const

/** What can be done with the order now; the orders themselves check it again. */
async function stepsOf(p: TelegramPlatform, channelId: number, publicId: string) {
  const [order] = await p.db
    .select({
      number: orders.number,
      state: orders.state,
      sent: orders.fulfillmentStatus,
      onItsWay: sql<number>`EXISTS (SELECT 1 FROM ${fulfillments} f
        WHERE f."order_id" = "orders"."id" AND f."state" = 'shipped')`,
    })
    .from(orders)
    .where(and(eq(orders.publicId, publicId), eq(orders.channelId, channelId)))
    .limit(1)
  if (!order) return null
  const open = order.state === "placed"
  const steps: (keyof typeof LABELS)[] = []
  if (open && ["unfulfilled", "partially_fulfilled"].includes(order.sent)) steps.push("ship")
  if (order.onItsWay) steps.push("deliver")
  if (open && ["fulfilled", "delivered"].includes(order.sent)) steps.push("complete")
  if (open && order.sent === "unfulfilled") steps.push("ask")
  return { number: order.number, steps }
}

/**
 * A button under the message of a new order. Only chats chosen in the settings count, and only
 * while the owner lets the message have buttons.
 */
export async function pressOrderButton(
  ctx: { platform: TelegramPlatform; now: number; orders: TelegramOrders },
  bot: TelegramBot,
  tap: OrderTap,
): Promise<TelegramReply> {
  const { platform: p, now } = ctx
  const { channelId } = bot
  const { lang } = await shopScene(p, channelId, null)
  const locale = localeOf(lang)
  const answer = (text?: string): TelegramReply => ({
    method: "answerCallbackQuery",
    callback_query_id: tap.id,
    ...(text ? { text: text.slice(0, 200), show_alert: true } : {}),
  })
  const chatId = String(tap.message.chat.id)
  const chat = (await telegramChatsOf(p, channelId)).find((one) => one.chatId === chatId)
  const [, name = "", publicId = ""] = /^o:([a-z]+):(\w+)$/.exec(tap.data) ?? []
  const step = STEPS.find((one) => one === name)
  if (!bot.orderButtons || !chat || !step) return answer(m.tg_buttons_off({}, { locale }))
  const order = await stepsOf(p, channelId, publicId)
  if (!order) return answer(m.tg_failed({}, { locale }))

  const link = tap.message.reply_markup?.inline_keyboard.flat().find((one) => one.url)
  /** Writes the message anew with where the order stands now; the button that opens it stays. */
  const show = async (rows: TelegramButton[][]) => {
    const html = await orderHtml(p, bot, publicId, locale)
    if (!html) return
    const reply_markup = {
      inline_keyboard: [...(link?.url ? [[{ text: link.text, url: link.url }]] : []), ...rows],
    }
    await telegram(
      p,
      bot.token,
      (api) =>
        api.editMessageText({
          chat_id: chatId,
          message_id: tap.message.message_id,
          text: html,
          parse_mode: "HTML",
          link_preview_options: { is_disabled: true },
          reply_markup,
        }),
      // Pressed twice: the message looks like that already.
    ).catch((error: Error) => console.warn(`[telegram] buttons: ${error.message}`))
  }
  const back = press("close", publicId, m.tg_back({}, { locale }))

  if (step === "close") {
    await show([[menuButton(publicId, locale)]])
    return answer()
  }
  if (step === "menu") {
    if (order.steps.length === 0) return answer(m.tg_nothing({}, { locale }))
    const rows = order.steps.map((one) => [press(one, publicId, LABELS[one]({}, { locale }))])
    await show([...rows, [back]])
    return answer()
  }
  if (step === "ask") {
    await show([[press("cancel", publicId, m.tg_cancel_sure({}, { locale }))], [back]])
    return answer()
  }
  const who = tap.from.username ? `@${tap.from.username}` : (tap.from.first_name ?? "")
  let money: Money
  try {
    money = await changeOrder(ctx, channelId, publicId, step)
  } catch (error) {
    if (!(error instanceof DomainError)) throw error
    console.warn(`[telegram] ${step} ${publicId}: ${errorReason(error)}`)
    return answer(m.tg_failed({}, { locale }))
  }
  const audit = telegramAudit({ ...ctx, channelId, actor: ANONYMOUS_ACTOR }, "order", {
    order: publicId,
    step,
    by: who,
  })
  await p.atomic([audit])
  await show([[menuButton(publicId, locale)]])
  const words = [
    DONE[step]({ number: order.number, name: who }, { locale }),
    ...(money === "back" ? [m.tg_refunded({}, { locale })] : []),
    ...(money === "failed" ? [m.tg_refund_failed({}, { locale })] : []),
  ]
  // The change is made; that nobody could be told does not undo it.
  await sendTelegram(p, bot, chat, { html: escapeHtml(words.join("\n")) }).catch((error: Error) =>
    console.warn(`[telegram] ${step} not told: ${error.message}`),
  )
  return answer()
}

/** Whether money went back, should have but did not, or none was to be moved here. */
type Money = "back" | "failed" | "none"

async function changeOrder(
  { platform, now, orders: { requestId, methods } }: Parameters<typeof pressOrderButton>[0],
  channelId: number,
  orderPublicId: string,
  action: Action,
): Promise<Money> {
  const ctx = { platform, now, requestId, channelId, actor: ANONYMOUS_ACTOR }
  if (action === "ship") await shipOrder(ctx, { orderPublicId })
  if (action === "deliver") await deliverOrder(ctx, { orderPublicId })
  if (action === "complete") await transitionOrder(ctx, { orderPublicId, to: "completed" })
  if (action !== "cancel") return "none"
  const done = await cancelOrder(ctx, { orderPublicId, methodOf: await methods() })
  if (done.failedRefunds.length + done.failedReleases.length > 0) return "failed"
  return done.refunds.length > 0 ? "back" : "none"
}
