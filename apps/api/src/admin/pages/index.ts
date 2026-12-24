import { contract, getAgentTool, RpcError } from "@openmers/contract"
import {
  assertNotAutomated,
  automatePolicy,
  createPage,
  deletePage,
  duplicatePage,
  getLegalRoleAssignment,
  getPage,
  legalTemplates,
  listPages,
  listPolicies,
  listPolicyVariables,
  policyPage,
  removePolicy,
  savePolicy,
  setLegalRoleAssignment,
  setPageChannels,
  updatePage,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf, requirePermission } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"
import { assertRecordAccess } from "../accessScope"

const list = fromContract(contract.admin.pages.list)
const get = fromContract(contract.admin.pages.get)
const create = fromContract(contract.admin.pages.create)
const update = fromContract(contract.admin.pages.update)
const duplicate = fromContract(contract.admin.pages.duplicate)
const remove = fromContract(contract.admin.pages.delete)
const setChannels = fromContract(contract.admin.pages.setChannels)
const legalRolesGet = guardOf(contract.admin.pages.legalRoles.get)
const { policies } = contract.admin.pages
const policiesList = guardOf(policies.list)
const policyAutomate = fromContract(policies.automate)
const policyVariables = fromContract(policies.variables)
const policySave = fromContract(policies.save)
const policyRemove = fromContract(policies.remove)
const legalRolesSet = fromContract(contract.admin.pages.legalRoles.set)

/** Admin pages (`/rpc/admin/pages/*`): thin handlers over `core`, scoped to the current channel. */
export const pagesRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listPages(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/legalRoles/get", legalRolesGet, async (c) =>
    c.json(await getLegalRoleAssignment(c.var.rpc.ctx), 200),
  )
  .post("/legalRoles/set", purgeShell, legalRolesSet.guard, legalRolesSet.input, async (c) =>
    c.json(await setLegalRoleAssignment(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post(
    "/legalTemplates",
    requirePermission("pages:read", {
      agentTool: getAgentTool(contract.admin.pages.legalTemplates as never),
    }),
    async (c) => c.json(await legalTemplates(c.var.rpc.ctx), 200),
  )
  .post("/policies/list", policiesList, async (c) =>
    c.json({ items: await listPolicies(c.var.rpc.ctx) }, 200),
  )
  .post("/policies/variables", policyVariables.guard, policyVariables.input, async (c) =>
    c.json({ items: await listPolicyVariables(c.var.rpc.ctx, c.req.valid("json").lang) }, 200),
  )
  .post("/policies/automate", purgeShell, policyAutomate.guard, policyAutomate.input, async (c) => {
    const { ctx } = c.var.rpc
    const { role } = c.req.valid("json")
    const page = await policyPage(ctx, role)
    if (page) await assertRecordAccess(c.var.rpc, policies.automate, "pages", page.publicId)
    return c.json(await automatePolicy(ctx, role), 200)
  })
  .post("/policies/save", purgeShell, policySave.guard, policySave.input, async (c) => {
    const { ctx } = c.var.rpc
    const input = c.req.valid("json")
    const page = await policyPage(ctx, input.role)
    if (page) await assertRecordAccess(c.var.rpc, policies.save, "pages", page.publicId)
    return c.json(await savePolicy(ctx, input), 200)
  })
  .post("/policies/remove", purgeShell, policyRemove.guard, policyRemove.input, async (c) => {
    await removePolicy(c.var.rpc.ctx, c.req.valid("json").role)
    return c.json({ ok: true as const }, 200)
  })
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.pages.get, "pages", publicId)
    const page = await getPage(c.var.rpc.ctx, publicId)
    if (!page) throw new RpcError("NOT_FOUND", { message: "page not found" })
    return c.json(page, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const created = await createPage(c.var.rpc.ctx, c.req.valid("json"))
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.pages.update, "pages", input.publicId)
    await assertNotAutomated(c.var.rpc.ctx, input.publicId)
    const updated = await updatePage(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.pages.duplicate, "pages", publicId)
    const created = await duplicatePage(c.var.rpc.ctx, { publicId })
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.pages.delete, "pages", input.publicId)
    const deleted = await deletePage(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...deleted }, 200)
  })
  .post("/setChannels", setChannels.guard, setChannels.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.pages.setChannels,
      "pages",
      input.publicId,
      input.channelIds,
    )
    const result = await setPageChannels(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...result }, 200)
  })
