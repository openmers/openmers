import { client, procedure } from "./apiRpcShared"

const orders = client.admin.stockOrders
const suppliers = client.admin.suppliers

/** Transfers, purchase orders and suppliers. */
export const stockOrdersRpc = {
  stockOrders: {
    key: () => [["admin", "stockOrders"]],
    list: procedure(["admin", "stockOrders", "list"], orders.list),
    get: procedure(["admin", "stockOrders", "get"], orders.get),
    create: procedure(["admin", "stockOrders", "create"], orders.create),
    update: procedure(["admin", "stockOrders", "update"], orders.update),
    send: procedure(["admin", "stockOrders", "send"], orders.send),
    receive: procedure(["admin", "stockOrders", "receive"], orders.receive),
    close: procedure(["admin", "stockOrders", "close"], orders.close),
    cancel: procedure(["admin", "stockOrders", "cancel"], orders.cancel),
  },
  suppliers: {
    key: () => [["admin", "suppliers"]],
    list: procedure(["admin", "suppliers", "list"], suppliers.list),
    create: procedure(["admin", "suppliers", "create"], suppliers.create),
    update: procedure(["admin", "suppliers", "update"], suppliers.update),
    delete: procedure(["admin", "suppliers", "delete"], suppliers.delete),
  },
}
