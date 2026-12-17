import { contract } from "@openmers/contract"
import {
  adjustStoreCredit,
  getBalance,
  listEntries,
  resolveStoreCreditCustomer,
  type StoreCreditEntryView,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminCtx } from "../commerceCtx"
import { assertCustomerAccess } from "./access"

const get = fromContract(contract.admin.customers.credit.get)
const adjust = fromContract(contract.admin.customers.credit.adjust)

/** Contract shape keeps the public ledger id and drops internal columns. */
function entryView(entry: StoreCreditEntryView) {
  return {
    id: entry.publicId,
    amount: entry.amount,
    currency: entry.currency,
    reason: entry.reason,
    createdAt: entry.createdAt,
  }
}

/** Admin customer store credit (`/rpc/admin/customers/credit/*`): thin handlers over `core`. */
export const creditRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { customerId } = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.credit.get, customerId)
    const channelId = c.var.rpc.ctx.channel.id
    const currency = c.var.rpc.ctx.currency
    const customer = await resolveStoreCreditCustomer(c.var.rpc.platform, {
      customerPublicId: customerId,
      channelId,
    })
    const [balance, entries] = await Promise.all([
      getBalance(c.var.rpc.platform, customer.id, currency),
      listEntries(c.var.rpc.platform, customer.id, currency),
    ])
    return c.json({ balance, currency, entries: entries.map(entryView) }, 200)
  })
  .post("/adjust", adjust.guard, adjust.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.credit.adjust, input.customerId)
    const { ctx } = await adminCtx(c.var.rpc)
    const result = await adjustStoreCredit(ctx.platform, {
      customerId: input.customerId,
      channelId: ctx.channelId,
      currency: c.var.rpc.ctx.currency,
      amount: input.amount,
      reason: input.reason,
      now: ctx.now,
      requestId: ctx.requestId,
      actor: ctx.actor,
    })
    return c.json({ balance: result.balance, entry: entryView(result.entry) }, 200)
  })
