import { client, procedure } from "./apiRpcShared"

const channels = client.admin.channels
const markets = client.admin.markets

export const marketsRpc = {
  channels: {
    key: () => [["admin", "channels"]],
    list: procedure(["admin", "channels", "list"], channels.list),
    get: procedure(["admin", "channels", "get"], channels.get),
    update: procedure(["admin", "channels", "update"], channels.update),
    previewCurrency: procedure(["admin", "channels", "previewCurrency"], channels.previewCurrency),
    changeCurrency: procedure(["admin", "channels", "changeCurrency"], channels.changeCurrency),
    domains: {
      add: procedure(["admin", "channels", "domains", "add"], channels.domains.add),
      remove: procedure(["admin", "channels", "domains", "remove"], channels.domains.remove),
      setPrimary: procedure(
        ["admin", "channels", "domains", "setPrimary"],
        channels.domains.setPrimary,
      ),
    },
  },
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
