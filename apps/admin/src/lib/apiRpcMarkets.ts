import { client, procedure } from "./apiRpcShared"

const markets = client.admin.markets

export const marketsRpc = {
  markets: {
    key: () => [["admin", "markets"]],
    list: procedure(["admin", "markets", "list"], markets.list),
    create: procedure(["admin", "markets", "create"], markets.create),
    update: procedure(["admin", "markets", "update"], markets.update),
    delete: procedure(["admin", "markets", "delete"], markets.delete),
    missingTranslations: procedure(
      ["admin", "markets", "missingTranslations"],
      markets.missingTranslations,
    ),
  },
}
