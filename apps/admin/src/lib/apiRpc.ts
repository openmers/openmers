import { agentRpc } from "./apiRpcAgent"
import { blogCommentsRpc } from "./apiRpcBlogComments"
import { campaignsRpc } from "./apiRpcCampaigns"
import { catalogRpc } from "./apiRpcCatalog"
import { commerceRpc } from "./apiRpcCommerce"
import { giftCardsRpc } from "./apiRpcGiftCards"
import { newRpc } from "./apiRpcNew"
import { productsRpc } from "./apiRpcProducts"

export { RpcError } from "./apiRpcShared"

/** Hono RPC routes (migrated from oRPC one area at a time). */
export const rpc = {
  admin: {
    ...catalogRpc,
    ...giftCardsRpc,
    ...blogCommentsRpc,
    ...newRpc,
    ...commerceRpc,
    ...productsRpc,
    ...agentRpc,
    ...campaignsRpc,
  },
}
