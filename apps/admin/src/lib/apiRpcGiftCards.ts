import { client, procedure } from "./apiRpcShared"

const giftCards = client.admin.giftCards

export const giftCardsRpc = {
  giftCards: {
    key: () => [["admin", "giftCards"]],
    list: procedure(["admin", "giftCards", "list"], giftCards.list),
    create: procedure(["admin", "giftCards", "create"], giftCards.create),
    void: procedure(["admin", "giftCards", "void"], giftCards.void),
  },
}
