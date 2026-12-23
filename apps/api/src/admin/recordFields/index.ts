import { contract, getAdminAccess, RpcError } from "@openmers/contract"
import { getRecordFields, type RecordFieldEntity, setRecordFields } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, type Procedure } from "../accessScope"
import { assertCustomerAccess } from "../customers/access"
import { assertGlobalAccess } from "../globalAccess"
import { assertOrderAccess } from "../orderAccess"

const { admin } = contract
const get = fromContract(admin.recordFields.get)
const set = fromContract(admin.recordFields.set)

type Check = (context: ApiContext, procedure: Procedure, id: string) => Promise<void>
type Rule = { read: Procedure; write: Procedure; check: Check }

/** Each kind of record is read and written under the same rules as its own screen. */
const RULES: Record<RecordFieldEntity, Rule> = {
  collection: {
    read: admin.collections.get,
    write: admin.collections.update,
    check: (context, procedure, id) => assertRecordAccess(context, procedure, "collections", id),
  },
  page: {
    read: admin.pages.get,
    write: admin.pages.update,
    check: (context, procedure, id) => assertRecordAccess(context, procedure, "pages", id),
  },
  post: {
    read: admin.posts.get,
    write: admin.posts.update,
    check: (context, procedure, id) => assertRecordAccess(context, procedure, "posts", id),
  },
  customer: {
    read: admin.customers.get,
    write: admin.customers.disable,
    check: (context, procedure, id) => assertCustomerAccess(context, procedure, id),
  },
  order: {
    read: admin.orders.get,
    write: admin.orders.setShippingAddress,
    check: (context, _procedure, id) => assertOrderAccess(context, id),
  },
  company: {
    read: admin.companies.get,
    write: admin.companies.update,
    check: async (context, procedure) => assertGlobalAccess(context, procedure),
  },
}

async function assertAccess(
  context: ApiContext,
  entity: RecordFieldEntity,
  action: "read" | "write",
  id: string,
): Promise<void> {
  const rule = RULES[entity]
  const permission = getAdminAccess(rule[action])
  if (!permission || !context.ctx.actor.permissions.has(permission)) throw new RpcError("FORBIDDEN")
  await rule.check(context, rule[action], id)
}

/** Custom field values of one record (`/rpc/admin/recordFields/*`). */
export const recordFieldsRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { entity, id } = c.req.valid("json")
    await assertAccess(c.var.rpc, entity, "read", id)
    return c.json({ values: await getRecordFields(c.var.rpc.platform.db, entity, id) }, 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const { entity, id, values } = c.req.valid("json")
    await assertAccess(c.var.rpc, entity, "write", id)
    return c.json({ values: await setRecordFields(c.var.rpc.ctx, entity, id, values) }, 200)
  })
