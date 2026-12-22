import type { CodeRun } from "@openmers/core"

/** Test shop that lets the app read orders and nothing else. */
export const readsOrders: CodeRun["store"] = async (path, input) => {
  if (path !== "orders.list") throw new Error(`not allowed: ${path}`)
  return { orders: [{ id: "ord_1" }], asked: input }
}
