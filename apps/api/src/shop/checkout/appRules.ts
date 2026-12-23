import { type CheckoutRefusal, RpcError } from "@openmers/contract"
import {
  type CartData,
  type CartTotals,
  type CheckoutAnswer,
  type CheckoutApp,
  listCheckoutApps,
  loadLiveCode,
  noteFailedRun,
  noteGoodRun,
  readCheckoutAnswers,
} from "@openmers/core"
import { z } from "zod"
import { runFunction } from "../../admin/storeApps/runFunction"
import { backgroundAdminContext } from "../../rpc/background"
import type { ApiContext } from "../../rpc/base"

/** A buyer waits for the answer. */
const RULE_MS = 1000

type Order = {
  cart: CartData
  totals: CartTotals
  paymentMethod: string
  sent: Readonly<Record<string, string>>
  /** Until when the order holds its stock; a rule can hold its own record as long. */
  holdUntil: number
}

/** Nothing passes the order; a message stops it, at one of the app's own fields when it names one. */
const verdict = z.union([
  z.null(),
  z.object({ message: z.string().trim().min(1).max(300), field: z.string().max(40).optional() }),
])

const refuse = (field: string | null, message: string | null) => {
  const data: CheckoutRefusal = { refused: { field, message } }
  return new RpcError("INVALID_INPUT", { message: "an app refused the order", data })
}

/** What a rule sees of the order. Also written down in the agent's guide (`storeApps/guide.ts`). */
const orderView = (lang: string, order: Order, answers: readonly CheckoutAnswer[]) => ({
  cart: order.cart.cart.publicId,
  lang,
  currency: order.totals.currency,
  total: order.totals.gross,
  paymentMethod: order.paymentMethod,
  holdUntil: order.holdUntil,
  email: order.cart.cart.email,
  shippingAddress: order.cart.cart.shippingAddress,
  billingAddress: order.cart.cart.billingAddress,
  lines: order.cart.lines.map(({ variantPublicId, sku, name, quantity, personalization }) => ({
    variant: variantPublicId,
    sku,
    name,
    quantity,
    personalization,
  })),
  fields: Object.fromEntries(answers.map(({ key, value }) => [key, value])),
})

async function ask(
  context: Pick<ApiContext, "ctx" | "platform" | "commerce">,
  app: CheckoutApp & { rule: string },
  input: unknown,
) {
  const { platform, ctx, commerce } = context
  const code = await loadLiveCode(platform, app.key)
  const admin =
    code.appliedByAdminId === null
      ? null
      : await backgroundAdminContext(platform, {
          adminUserId: code.appliedByAdminId,
          channelId: ctx.channel.id,
          now: ctx.now,
          commerce,
        })
  if (!admin) throw new Error("who applied it has no access any more")
  const call = { name: app.rule, input, timeoutMs: RULE_MS, unattended: true, readOnly: true }
  const result = await runFunction(admin, code, call)
  if (!result.ok) throw new Error(result.message)
  return verdict.parse(result.output ?? null)
}

/**
 * Fields and rules the shop's own apps add to the checkout. It runs inside `reserve`, the only way a buyer
 * can place an order, so no page or direct call goes around it. A rule that fails stops the order, unless
 * who applied the app chose to let orders through.
 */
export async function passAppRules(
  context: Pick<ApiContext, "ctx" | "platform" | "commerce">,
  order: Order,
): Promise<CheckoutAnswer[]> {
  const { ctx } = context
  const apps = await listCheckoutApps(context.platform)
  if (apps.length === 0) return []
  // staff read the labels too, so they are kept in the shop's own language
  const { answers, refused } = readCheckoutAnswers(apps, order.sent, [ctx.channel.defaultLang])
  if (refused) throw refuse(refused, null)
  const checks = apps.map(async (app) => {
    if (app.rule === null) return
    const own = answers.filter((answer) => answer.app === app.key)
    const verdictOf = await ask(
      context,
      { ...app, rule: app.rule },
      orderView(ctx.lang, order, own),
    )
    await noteGoodRun(context.platform, { key: app.key, kind: "run" }, ctx.now)
    if (!verdictOf) return
    const field = app.fields.some(({ key }) => key === verdictOf.field)
      ? verdictOf.field
      : undefined
    throw refuse(field ? `${app.key}.${field}` : null, verdictOf.message)
  })
  const settled = await Promise.allSettled(checks)
  for (const [index, result] of settled.entries()) {
    if (result.status === "fulfilled") continue
    if (result.reason instanceof RpcError) throw result.reason
    const app = apps[index]
    if (app) {
      const error = `${app.rule}: ${result.reason instanceof Error ? result.reason.message : "failed"}`
      const failed = { key: app.key, error, channelId: ctx.channel.id, critical: true }
      await noteFailedRun(context.platform, failed, ctx.now)
    }
    console.error(`[checkout.rule] ${app?.key} gave no answer: ${result.reason}`)
    if (!app?.passOnFailure) throw new RpcError("CONFLICT", { message: "a checkout rule failed" })
  }
  return answers
}
