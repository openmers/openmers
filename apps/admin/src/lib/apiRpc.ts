import { agentRpc } from "./apiRpcAgent"
import { blogCommentsRpc } from "./apiRpcBlogComments"
import { campaignsRpc } from "./apiRpcCampaigns"
import { catalogRpc } from "./apiRpcCatalog"
import { commerceRpc } from "./apiRpcCommerce"
import { draftOrdersRpc } from "./apiRpcDrafts"
import { fieldDefinitionsRpc } from "./apiRpcFields"
import { giftCardsRpc } from "./apiRpcGiftCards"
import { marketsRpc } from "./apiRpcMarkets"
import { newRpc } from "./apiRpcNew"
import { notificationsRpc } from "./apiRpcNotifications"
import { productsRpc } from "./apiRpcProducts"
import { stockOrdersRpc } from "./apiRpcStock"
import { storeAppsRpc } from "./apiRpcStoreApps"

export { RpcError } from "./apiRpcShared"

/** Hono RPC routes (migrated from oRPC one area at a time). */
export const rpc = {
  admin: {
    ...catalogRpc,
    ...marketsRpc,
    ...draftOrdersRpc,
    ...fieldDefinitionsRpc,
    ...stockOrdersRpc,
    ...giftCardsRpc,
    ...blogCommentsRpc,
    ...newRpc,
    ...notificationsRpc,
    ...storeAppsRpc,
    ...commerceRpc,
    ...productsRpc,
    ...agentRpc,
    ...campaignsRpc,
  },
}
