import { contract, RpcError } from "@openmers/contract"
import {
  agreeDraftPrices,
  createDraftOrder,
  deleteDraftOrder,
  listDraftOrders,
  resolveOrderCompany,
  sendDraftOrder,
  updateDraftOrder,
  upsertCheckoutCustomer,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertOrderInScope, orderCustomer } from "../orders/createAccess"
import { manualMethods, placeCart } from "../orders/placeCart"
import { copyOrder } from "./copyOrder"
import { draftInput } from "./draftInput"
import { draftLink, draftView, pricedDraft } from "./readDraft"

const drafts = contract.admin.draftOrders
const list = fromContract(drafts.list)
const get = fromContract(drafts.get)
const create = fromContract(drafts.create)
const fromOrder = fromContract(drafts.fromOrder)
const update = fromContract(drafts.update)
const remove = fromContract(drafts.delete)
const send = fromContract(drafts.send)
const complete = fromContract(drafts.complete)

const OK = { ok: true as const }

/** A draft of another customer or region than the admin may handle reads as missing or refused. */
async function assertDraftAccess(context: ApiContext, id: string) {
  const { draft, cart } = await pricedDraft(context, id)
  if (draft.customer) await orderCustomer(context, draft.customer.id)
  const region = cart.data.cart.shippingAddress?.region
  await assertOrderInScope(context, typeof region === "string" ? region : null, null)
  return { draft, cart }
}

/** Lines saved without a price take what the shop asks this customer now, and keep it. */
async function agreePrices(context: ApiContext, id: string) {
  const { draft, cart } = await pricedDraft(context, id)
  const open = new Set(cart.data.lines.flatMap((l) => (l.customPrice == null ? [l.id] : [])))
  await agreeDraftPrices(
    context.ctx,
    draft.cart,
    cart.totals.lines.filter((line) => open.has(line.lineId)),
  )
}

async function completeDraft(
  context: ApiContext,
  input: { id: string; version: number; paymentMethod: string },
) {
  const { draft, cart } = await assertDraftAccess(context, input.id)
  if (draft.version !== input.version) throw new RpcError("CONFLICT")
  if (draft.status === "ordered" || draft.status === "paying") {
    throw new RpcError("CONFLICT", { message: "this draft is already ordered or being paid" })
  }
  const method = (await manualMethods(context)).find((m) => m.code === input.paymentMethod)
  if (!method) throw new RpcError("INVALID_INPUT", { message: "unknown payment method" })
  const { email, billingAddress, shippingAddress } = cart.data.cart
  const named = billingAddress ?? shippingAddress
  const text = (value: unknown) => (typeof value === "string" ? value.trim() || null : null)
  let customer = draft.customer ? await orderCustomer(context, draft.customer.id) : null
  if (!customer) {
    if (!email) throw new RpcError("INVALID_INPUT", { message: "choose a customer or an e-mail" })
    const guest = await upsertCheckoutCustomer(context.ctx, {
      email,
      channelId: context.ctx.channel.id,
      firstName: text(named?.firstName),
      lastName: text(named?.lastName),
      locale: context.ctx.lang,
    })
    customer = { id: guest.customerId, publicId: guest.publicId, email }
  }
  return placeCart(context, {
    cartPublicId: draft.cart,
    customer,
    method,
    companyId: await resolveOrderCompany(context.platform, customer.id, undefined),
    note: null,
  })
}

/** Draft orders (`/rpc/admin/draftOrders/*`): prepared here, paid by link or ordered by hand. */
export const draftOrdersRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { ctx, platform } = c.var.rpc
    const input = { ...c.req.valid("json"), channelId: ctx.channel.id }
    const { items, nextCursor } = await listDraftOrders(platform, input)
    return c.json({ items: items.map(({ cart: _, ...item }) => item), nextCursor }, 200)
  })
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await draftView(c.var.rpc, c.req.valid("json").id), 200),
  )
  .post("/create", create.guard, create.input, async (c) => {
    const context = c.var.rpc
    const { id } = await createDraftOrder(
      context.ctx,
      await draftInput(context, c.req.valid("json")),
    )
    await agreePrices(context, id)
    return c.json({ ...OK, id }, 200)
  })
  .post("/fromOrder", fromOrder.guard, fromOrder.input, async (c) => {
    const context = c.var.rpc
    const { id } = await createDraftOrder(
      context.ctx,
      await copyOrder(context, c.req.valid("json").order),
    )
    await agreePrices(context, id)
    return c.json({ ...OK, id }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const context = c.var.rpc
    const { id, version, ...body } = c.req.valid("json")
    await assertDraftAccess(context, id)
    await updateDraftOrder(context.ctx, { ...(await draftInput(context, body)), id, version })
    await agreePrices(context, id)
    return c.json(OK, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertDraftAccess(c.var.rpc, input.id)
    await deleteDraftOrder(c.var.rpc.ctx, input)
    return c.json(OK, 200)
  })
  .post("/send", send.guard, send.input, async (c) => {
    const context = c.var.rpc
    const { id, message } = c.req.valid("json")
    const { draft, cart } = await assertDraftAccess(context, id)
    const { email, currency } = cart.data.cart
    if (draft.order) throw new RpcError("CONFLICT", { message: "this draft is already ordered" })
    if (!email) throw new RpcError("INVALID_INPUT", { message: "add an e-mail address first" })
    if (cart.totals.unavailable.length > 0) {
      throw new RpcError("INVALID_INPUT", { message: "give every line a price first" })
    }
    const url = await draftLink(context, draft.cart)
    if (!url) throw new RpcError("CONFLICT", { message: "the shop has no address yet" })
    const { lang } = context.ctx
    const total = new Intl.NumberFormat(lang, { style: "currency", currency })
    const digits = total.resolvedOptions().maximumFractionDigits ?? 2
    await sendDraftOrder(context.ctx, {
      id,
      to: email,
      lang,
      data: {
        customerName: draft.customer?.name ?? email,
        number: draft.number,
        ...(message ? { message } : {}),
        lines: cart.data.lines.map(({ name, quantity }) => ({ name, quantity })),
        total: total.format(cart.totals.gross / 10 ** digits),
        url,
      },
    })
    return c.json(OK, 200)
  })
  .post("/complete", complete.guard, complete.input, async (c) =>
    c.json(await completeDraft(c.var.rpc, c.req.valid("json")), 200),
  )
