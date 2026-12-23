import { contract, RpcError } from "@openmers/contract"
import {
  cancelStockOrder,
  closeStockOrder,
  createStockOrder,
  createSupplier,
  deleteSupplier,
  getStockOrder,
  listStockOrders,
  listSuppliers,
  receiveStockOrder,
  type StockOrderItemInput,
  sendStockOrder,
  updateStockOrder,
  updateSupplier,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, type Procedure } from "../accessScope"
import { assertGlobalAccess } from "../globalAccess"
import { productDenial, productScope } from "../products/access"

const orders = contract.admin.stockOrders
const list = fromContract(orders.list)
const get = fromContract(orders.get)
const create = fromContract(orders.create)
const update = fromContract(orders.update)
const send = fromContract(orders.send)
const receive = fromContract(orders.receive)
const close = fromContract(orders.close)
const cancel = fromContract(orders.cancel)

const suppliers = contract.admin.suppliers
const supplierList = fromContract(suppliers.list)
const supplierCreate = fromContract(suppliers.create)
const supplierUpdate = fromContract(suppliers.update)
const supplierDelete = fromContract(suppliers.delete)

const OK = { ok: true as const }

async function assertItems(
  context: ApiContext,
  procedure: Procedure,
  items: readonly StockOrderItemInput[] = [],
) {
  if (items.length === 0) return
  const scope = await productScope(context)
  for (const { variantPublicId } of items) {
    const denial = await productDenial(context, procedure, "variants", variantPublicId, scope)
    if (denial) throw new RpcError(denial)
  }
}

/** Transfers and purchase orders (`/rpc/admin/stockOrders/*`), held to the warehouses' channels. */
export const stockOrdersRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) => {
    const { ctx } = c.var.rpc
    const input = { ...c.req.valid("json"), channelIds: [ctx.channel.id] }
    return c.json(await listStockOrders(ctx, input), 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const { id } = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.get, "stockOrders", id)
    return c.json(await getStockOrder(c.var.rpc.ctx, id), 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    const context = c.var.rpc
    for (const place of [input.sourceLocationPublicId, input.locationPublicId]) {
      if (place) await assertRecordAccess(context, orders.create, "locations", place)
    }
    await assertItems(context, orders.create, input.items)
    return c.json({ ...OK, ...(await createStockOrder(context.ctx, input)) }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.update, "stockOrders", input.id)
    await assertItems(c.var.rpc, orders.update, input.items)
    await updateStockOrder(c.var.rpc.ctx, input)
    return c.json(OK, 200)
  })
  .post("/send", send.guard, send.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.send, "stockOrders", input.id)
    await sendStockOrder(c.var.rpc.ctx, input)
    return c.json(OK, 200)
  })
  .post("/receive", receive.guard, receive.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.receive, "stockOrders", input.id)
    return c.json({ ...OK, ...(await receiveStockOrder(c.var.rpc.ctx, input)) }, 200)
  })
  .post("/close", close.guard, close.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.close, "stockOrders", input.id)
    await closeStockOrder(c.var.rpc.ctx, input)
    return c.json(OK, 200)
  })
  .post("/cancel", cancel.guard, cancel.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, orders.cancel, "stockOrders", input.id)
    await cancelStockOrder(c.var.rpc.ctx, input)
    return c.json(OK, 200)
  })

/** Suppliers (`/rpc/admin/suppliers/*`): shared by all channels, so a write needs all of them. */
export const suppliersRoutes = new Hono<RpcEnv>()
  .post("/list", supplierList.guard, supplierList.input, async (c) =>
    c.json(await listSuppliers(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/create", supplierCreate.guard, supplierCreate.input, async (c) => {
    assertGlobalAccess(c.var.rpc, suppliers.create)
    return c.json({ ...OK, ...(await createSupplier(c.var.rpc.ctx, c.req.valid("json"))) }, 200)
  })
  .post("/update", supplierUpdate.guard, supplierUpdate.input, async (c) => {
    assertGlobalAccess(c.var.rpc, suppliers.update)
    await updateSupplier(c.var.rpc.ctx, c.req.valid("json"))
    return c.json(OK, 200)
  })
  .post("/delete", supplierDelete.guard, supplierDelete.input, async (c) => {
    assertGlobalAccess(c.var.rpc, suppliers.delete)
    await deleteSupplier(c.var.rpc.ctx, c.req.valid("json"))
    return c.json(OK, 200)
  })
