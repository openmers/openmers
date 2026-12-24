import { client, procedure } from "./apiRpcShared"

const drafts = client.admin.draftOrders

/** Orders prepared by the shop, saved list views and customer events. */
export const draftOrdersRpc = {
  draftOrders: {
    key: () => [["admin", "draftOrders"]],
    list: procedure(["admin", "draftOrders", "list"], drafts.list),
    get: procedure(["admin", "draftOrders", "get"], drafts.get),
    create: procedure(["admin", "draftOrders", "create"], drafts.create),
    fromOrder: procedure(["admin", "draftOrders", "fromOrder"], drafts.fromOrder),
    update: procedure(["admin", "draftOrders", "update"], drafts.update),
    delete: procedure(["admin", "draftOrders", "delete"], drafts.delete),
    send: procedure(["admin", "draftOrders", "send"], drafts.send),
    complete: procedure(["admin", "draftOrders", "complete"], drafts.complete),
  },
  customerEvents: {
    get: procedure(["admin", "customerEvents", "get"], client.admin.customerEvents.get),
    update: procedure(["admin", "customerEvents", "update"], client.admin.customerEvents.update),
  },
  savedViews: {
    key: () => [["admin", "savedViews"]],
    list: procedure(["admin", "savedViews", "list"], client.admin.savedViews.list),
    create: procedure(["admin", "savedViews", "create"], client.admin.savedViews.create),
    delete: procedure(["admin", "savedViews", "delete"], client.admin.savedViews.delete),
  },
}
