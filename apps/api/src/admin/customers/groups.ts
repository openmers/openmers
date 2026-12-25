import { contract, RpcError } from "@openmers/contract"
import {
  addGroupMember,
  countCustomers,
  createManualGroup,
  createSmartGroup,
  deleteManualGroup,
  deleteSmartGroup,
  listGroupMembers,
  listManualGroups,
  listSmartGroups,
  previewRule,
  removeGroupMember,
  renameManualGroup,
  updateSmartGroup,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import type { Procedure } from "../accessScope"
import { withContacts } from "../contactPrivacy"
import { hasGlobalAccess } from "../globalAccess"
import { assertCustomerAccess, customerCondition, customerScope } from "./access"
import { customerSummary } from "./view"

const preview = fromContract(contract.admin.customers.groups.previewRule)
const list = guardOf(contract.admin.customers.groups.list)
const create = fromContract(contract.admin.customers.groups.create)
const rename = fromContract(contract.admin.customers.groups.rename)
const remove = fromContract(contract.admin.customers.groups.delete)
const smartList = guardOf(contract.admin.customers.groups.smartList)
const smartCreate = fromContract(contract.admin.customers.groups.smartCreate)
const smartUpdate = fromContract(contract.admin.customers.groups.smartUpdate)
const smartDelete = fromContract(contract.admin.customers.groups.smartDelete)
const members = contract.admin.customers.groups.members
const membersList = fromContract(members.list)
const membersAdd = fromContract(members.add)
const membersRemove = fromContract(members.remove)

/**
 * A group is store-wide, so only an all-channel admin with an unrestricted `customers` policy may
 * create, rename or delete it; anyone else would change a record that other scopes depend on.
 */
async function assertGlobalGroupWrite(
  rpc: Pick<ApiContext, "admin" | "apiKey" | "platform">,
  procedure: Procedure,
): Promise<void> {
  if (!hasGlobalAccess(rpc, procedure)) throw new RpcError("FORBIDDEN")
  if ((await customerScope(rpc)).kind !== "allowAll") throw new RpcError("FORBIDDEN")
}

/** Admin customer groups (`/rpc/admin/customers/groups/*`): global group records, scoped members. */
export const groupsRoutes = new Hono<RpcEnv>()
  .post("/previewRule", preview.guard, preview.input, async (c) => {
    const result = await previewRule(c.var.rpc.platform, {
      rule: c.req.valid("json").rule,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      scoped: customerCondition(await customerScope(c.var.rpc)),
    })
    return c.json({ count: result.count, sample: result.sample.map(customerSummary) }, 200)
  })
  .post("/list", list, async (c) => {
    const seen = {
      channelId: c.var.rpc.ctx.channel.id,
      scoped: customerCondition(await customerScope(c.var.rpc)),
    }
    const [items, total] = await Promise.all([
      listManualGroups(c.var.rpc.platform, { ...seen }),
      countCustomers(c.var.rpc.platform, seen),
    ])
    return c.json(
      {
        items: items.map((group) => ({
          id: group.publicId,
          name: group.name,
          description: group.description,
          affectsCommerce: group.affectsCommerce,
          taxExempt: group.taxExempt,
          memberCount: group.memberCount,
          createdAt: group.createdAt,
          updatedAt: group.updatedAt,
        })),
        total,
      },
      200,
    )
  })
  .post("/create", create.guard, create.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.create)
    const input = c.req.valid("json")
    const { publicId } = await createManualGroup(c.var.rpc.ctx, {
      name: input.name,
      description: input.description ?? null,
      affectsCommerce: input.affectsCommerce,
      taxExempt: input.taxExempt,
      membersOf: input.membersOf,
    })
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/rename", rename.guard, rename.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.rename)
    const input = c.req.valid("json")
    const { changed } = await renameManualGroup(c.var.rpc.ctx, {
      groupPublicId: input.id,
      name: input.name,
      description: input.description,
      taxExempt: input.taxExempt,
    })
    // carts read who is exempt from the kept configuration
    if (input.taxExempt !== undefined) c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.delete)
    const { changed } = await deleteManualGroup(c.var.rpc.ctx, {
      groupPublicId: c.req.valid("json").id,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/smartList", smartList, async (c) => {
    const seen = {
      channelId: c.var.rpc.ctx.channel.id,
      scoped: customerCondition(await customerScope(c.var.rpc)),
    }
    const [items, total] = await Promise.all([
      listSmartGroups(c.var.rpc.platform, { ...seen, now: c.var.rpc.ctx.now }),
      countCustomers(c.var.rpc.platform, seen),
    ])
    return c.json(
      {
        items: items.map((group) => ({
          id: group.publicId,
          name: group.name,
          description: group.description,
          affectsCommerce: group.affectsCommerce,
          rule: group.rule,
          ruleVersion: group.ruleVersion,
          memberCount: group.memberCount,
          createdAt: group.createdAt,
          updatedAt: group.updatedAt,
        })),
        total,
      },
      200,
    )
  })
  .post("/smartCreate", smartCreate.guard, smartCreate.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.smartCreate)
    const input = c.req.valid("json")
    const { publicId } = await createSmartGroup(c.var.rpc.ctx, {
      name: input.name,
      description: input.description ?? null,
      rule: input.rule,
    })
    return c.json({ ok: true as const, id: publicId }, 200)
  })
  .post("/smartUpdate", smartUpdate.guard, smartUpdate.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.smartUpdate)
    const input = c.req.valid("json")
    const { changed } = await updateSmartGroup(c.var.rpc.ctx, {
      groupPublicId: input.id,
      name: input.name,
      description: input.description,
      rule: input.rule,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/smartDelete", smartDelete.guard, smartDelete.input, async (c) => {
    await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.smartDelete)
    const { changed } = await deleteSmartGroup(c.var.rpc.ctx, {
      groupPublicId: c.req.valid("json").id,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/members/list", membersList.guard, membersList.input, async (c) => {
    const input = c.req.valid("json")
    const page = await listGroupMembers(c.var.rpc.platform, {
      groupPublicId: input.id,
      channelId: c.var.rpc.ctx.channel.id,
      cursor: input.cursor,
      limit: input.limit,
      scoped: customerCondition(await customerScope(c.var.rpc)),
    })
    const items = page.items.map((row) => customerSummary(withContacts(c.var.rpc, row)))
    return c.json({ items, nextCursor: page.nextCursor }, 200)
  })
  .post("/members/add", membersAdd.guard, membersAdd.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.groups.members.add,
      input.customerId,
    )
    // Groups are global and may drive price lists or promotions, so a scoped admin cannot widen them.
    const groups = await listManualGroups(c.var.rpc.platform, {
      channelId: c.var.rpc.ctx.channel.id,
    })
    if (groups.find((g) => g.publicId === input.id)?.affectsCommerce) {
      await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.members.add)
    }
    const { changed } = await addGroupMember(c.var.rpc.ctx, {
      groupPublicId: input.id,
      customerPublicId: input.customerId,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
  .post("/members/remove", membersRemove.guard, membersRemove.input, async (c) => {
    const input = c.req.valid("json")
    await assertCustomerAccess(
      c.var.rpc,
      contract.admin.customers.groups.members.remove,
      input.customerId,
    )
    // Removing a member changes pricing the same way adding one does.
    const groups = await listManualGroups(c.var.rpc.platform, {
      channelId: c.var.rpc.ctx.channel.id,
    })
    if (groups.find((g) => g.publicId === input.id)?.affectsCommerce) {
      await assertGlobalGroupWrite(c.var.rpc, contract.admin.customers.groups.members.remove)
    }
    const { changed } = await removeGroupMember(c.var.rpc.ctx, {
      groupPublicId: input.id,
      customerPublicId: input.customerId,
    })
    return c.json({ ok: true as const, changed }, 200)
  })
