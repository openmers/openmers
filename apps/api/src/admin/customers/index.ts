import { contract, RpcError } from "@openmers/contract"
import {
  adminExportCustomerData,
  anonymizeCustomer,
  clearBounce,
  createAdminCustomer,
  getAdminCustomer,
  listAdminCustomers,
  mergeCustomers,
  previewMerge,
  releaseReservationStatements,
  setCustomerState,
  setLegalHold,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { seesContacts, withContacts } from "../contactPrivacy"
import { assertCustomerAccess, customerCondition, customerDenial, customerScope } from "./access"
import { contactRoutes } from "./contact"
import { creditRoutes } from "./credit"
import { groupsRoutes } from "./groups"
import { importRoutes } from "./importCsv"
import { notesRoutes } from "./notes"
import { tagsRoutes } from "./tags"
import { customerProfile, customerSummary } from "./view"

const list = fromContract(contract.admin.customers.list)
const get = fromContract(contract.admin.customers.get)
const create = fromContract(contract.admin.customers.create)
const anonymize = fromContract(contract.admin.customers.anonymize)
const clearBounceRoute = fromContract(contract.admin.customers.clearBounce)
const disable = fromContract(contract.admin.customers.disable)
const enable = fromContract(contract.admin.customers.enable)
const legalHold = fromContract(contract.admin.customers.setLegalHold)
const mergePreview = fromContract(contract.admin.customers.mergePreview)
const merge = fromContract(contract.admin.customers.merge)
const exportData = fromContract(contract.admin.customers.exportData)

/** Admin customers (`/rpc/admin/customers/*`): thin handlers over `core`, scoped to the current channel. */
export const customersRoutes = new Hono<RpcEnv>()
  .route("/", importRoutes)
  .route("/", contactRoutes)
  .post("/list", list.guard, list.input, async (c) => {
    const currency = c.var.rpc.ctx.channel.defaultCurrency
    const page = await listAdminCustomers(c.var.rpc.platform, {
      channelId: c.var.rpc.ctx.channel.id,
      scoped: customerCondition(await customerScope(c.var.rpc)),
      ...c.req.valid("json"),
      currency,
      exactContact: !seesContacts(c.var.rpc),
    })
    const items = page.items.map((row) => ({
      ...customerSummary(withContacts(c.var.rpc, row)),
      orderCount: row.orderCount,
      paidTotal: row.paidTotal,
      currency,
      lastOrderAt: row.lastOrderAt,
    }))
    return c.json({ items, nextCursor: page.nextCursor }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.get, c.req.valid("json").id)
    const customer = await getAdminCustomer(c.var.rpc.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      currency: c.var.rpc.ctx.currency,
    })
    if (!customer) throw new RpcError("NOT_FOUND")
    // Same rule as the write routes, so the panel can hide writes that would be refused.
    const denial = await customerDenial(
      c.var.rpc,
      contract.admin.customers.disable,
      customer.publicId,
    )
    return c.json(
      {
        customer: customerProfile(withContacts(c.var.rpc, customer)),
        manageable: denial === null,
      },
      200,
    )
  })
  .post("/create", create.guard, create.input, async (c) => {
    const { email, firstName, lastName, phone } = c.req.valid("json")
    const scope = customerCondition(await customerScope(c.var.rpc))
    const { publicId } = await createAdminCustomer(
      c.var.rpc.ctx,
      {
        email,
        channelId: c.var.rpc.ctx.channel.id,
        firstName: firstName || null,
        lastName: lastName || null,
        phone: phone || null,
      },
      scope,
    )
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/mergePreview", mergePreview.guard, mergePreview.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.mergePreview,
      input.keepId,
      input.mergeId,
    )
    const preview = await previewMerge(c.var.rpc.platform, {
      keepPublicId: input.keepId,
      mergePublicId: input.mergeId,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
    })
    return c.json(
      {
        ...preview,
        keep: withContacts(c.var.rpc, preview.keep),
        merge: withContacts(c.var.rpc, preview.merge),
      },
      200,
    )
  })
  .post("/merge", merge.guard, merge.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.merge,
      input.keepId,
      input.mergeId,
    )
    const { counts } = await mergeCustomers(c.var.rpc.ctx.platform, {
      keepPublicId: input.keepId,
      mergePublicId: input.mergeId,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    return c.json({ ok: true as const, counts }, 200)
  })
  .post("/anonymize", anonymize.guard, anonymize.input, async (c) => {
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.anonymize,
      c.req.valid("json").id,
    )
    const { changed } = await anonymizeCustomer(c.var.rpc.ctx.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
      releaseReservation: releaseReservationStatements,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/clearBounce", clearBounceRoute.guard, clearBounceRoute.input, async (c) => {
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.clearBounce,
      c.req.valid("json").id,
    )
    const { changed } = await clearBounce(c.var.rpc.ctx.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/disable", disable.guard, disable.input, async (c) => {
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.disable, c.req.valid("json").id)
    const { changed } = await setCustomerState(c.var.rpc.ctx.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      action: "disable",
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/enable", enable.guard, enable.input, async (c) => {
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.enable, c.req.valid("json").id)
    const { changed } = await setCustomerState(c.var.rpc.ctx.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      action: "enable",
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/setLegalHold", legalHold.guard, legalHold.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(c.var.rpc, contract.admin.customers.setLegalHold, input.id)
    const { changed } = await setLegalHold(c.var.rpc.ctx.platform, {
      customerPublicId: input.id,
      channelId: c.var.rpc.ctx.channel.id,
      on: input.on,
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/exportData", exportData.guard, exportData.input, async (c) => {
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.exportData,
      c.req.valid("json").id,
    )
    const data = await adminExportCustomerData(c.var.rpc.ctx.platform, {
      customerPublicId: c.req.valid("json").id,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      requestId: c.var.rpc.ctx.requestId,
      actor: c.var.rpc.ctx.actor,
    })
    c.header("cache-control", "no-store")
    return c.json(data, 200)
  })
  .route("/notes", notesRoutes)
  .route("/credit", creditRoutes)
  .route("/tags", tagsRoutes)
  .route("/groups", groupsRoutes)
