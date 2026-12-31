import { contract, RpcError } from "@openmers/contract"
import { Hono } from "hono"
import { adminsRoutes } from "../admin/admins"
import { agentRoutes } from "../admin/agent"
import { agentMemoryRoutes } from "../admin/agentMemory"
import { agentsRoutes } from "../admin/agents"
import { apiKeysRoutes } from "../admin/apiKeys"
import { appsRoutes } from "../admin/apps"
import { auditRoutes } from "../admin/audit"
import { authRoutes } from "../admin/auth"
import { automationsRoutes } from "../admin/automations"
import { backInStockRoutes as adminBackInStockRoutes } from "../admin/backInStock"
import { blogCommentsRoutes as adminBlogCommentsRoutes } from "../admin/blogComments"
import { campaignsRoutes } from "../admin/campaigns"
import { cartsRoutes } from "../admin/carts"
import { channelsRoutes } from "../admin/channels"
import { checkoutRoutes as adminCheckoutRoutes } from "../admin/checkout"
import { collectionsRoutes } from "../admin/collections"
import { companiesRoutes } from "../admin/companies"
import { contentEntriesRoutes, contentTypesRoutes } from "../admin/content"
import { customerEventsRoutes } from "../admin/customer-events"
import { customersRoutes } from "../admin/customers"
import { documentsRoutes } from "../admin/documents"
import { draftOrdersRoutes } from "../admin/draft-orders"
import { facetsRoutes } from "../admin/facets"
import { fieldDefinitionsRoutes } from "../admin/fieldDefinitions"
import { fulfillmentsRoutes } from "../admin/fulfillments"
import { giftCardsRoutes as adminGiftCardsRoutes } from "../admin/gift-cards"
import { invitesRoutes } from "../admin/invites"
import { launchesRoutes } from "../admin/launches"
import { marketingRoutes } from "../admin/marketing"
import { marketsRoutes } from "../admin/markets"
import { meRoutes } from "../admin/me"
import { mediaRoutes } from "../admin/media"
import { menusRoutes } from "../admin/menus"
import { messageTemplatesRoutes } from "../admin/messageTemplates"
import { notificationsRoutes } from "../admin/notifications"
import { offersRoutes } from "../admin/offers"
import { onboardingRoutes } from "../admin/onboarding"
import { ordersRoutes } from "../admin/orders"
import { outboxRoutes } from "../admin/outbox"
import { pagesRoutes } from "../admin/pages"
import { paymentCredentialsRoutes } from "../admin/payment-credentials"
import { paymentMethodsRoutes } from "../admin/payment-methods"
import { paymentsRoutes } from "../admin/payments"
import { postTagsRoutes } from "../admin/post-tags"
import { postsRoutes } from "../admin/posts"
import { priceListsRoutes } from "../admin/price-lists"
import { pricesRoutes } from "../admin/prices"
import { productsRoutes } from "../admin/products"
import { promotionsRoutes } from "../admin/promotions"
import { recordFieldsRoutes } from "../admin/recordFields"
import { redirectsRoutes } from "../admin/redirects"
import { reportsRoutes } from "../admin/reports"
import { returnsRoutes } from "../admin/returns"
import { reviewsRoutes as adminReviewsRoutes } from "../admin/reviews"
import { rolesRoutes } from "../admin/roles"
import { savedViewsRoutes } from "../admin/saved-views"
import { serviceKeysRoutes, webRoutes } from "../admin/serviceKeys"
import { setupRoutes } from "../admin/setup"
import { shippingMethodsRoutes } from "../admin/shipping-methods"
import { stockRoutes } from "../admin/stock"
import { stockOrdersRoutes, suppliersRoutes } from "../admin/stock/orders"
import { storeRoutes } from "../admin/store"
import { storeAppsRoutes } from "../admin/storeApps"
import { systemRoutes } from "../admin/system"
import { taxRoutes } from "../admin/tax"
import { telegramRoutes } from "../admin/telegram"
import { themesRoutes } from "../admin/themes"
import { whatsappRoutes } from "../admin/whatsapp"
import { wishlistRoutes as adminWishlistRoutes } from "../admin/wishlist"
import type { Invoke } from "../features/agent/tools/invoke"
import { accountRoutes } from "../shop/account"
import { shopAppsRoutes } from "../shop/apps"
import { backInStockRoutes } from "../shop/backInStock"
import { blogCommentsRoutes } from "../shop/blogComments"
import { cartRoutes } from "../shop/cart"
import { catalogRoutes } from "../shop/catalog"
import { checkoutRoutes } from "../shop/checkout"
import { downloadsRoutes } from "../shop/downloads"
import { getHealth } from "../shop/health/get"
import { lockRoutes } from "../shop/lock"
import { shopOffersRoutes } from "../shop/offers"
import { ordersRoutes as shopOrdersRoutes } from "../shop/orders"
import { reorderRoutes } from "../shop/reorder"
import { returnsRoutes as shopReturnsRoutes } from "../shop/returns"
import { reviewsRoutes } from "../shop/reviews"
import { uploadsRoutes } from "../shop/uploads"
import { visitsRoutes } from "../shop/visits"
import { wishlistRoutes } from "../shop/wishlist"
import { adminRouteMetas } from "./adminRoute"
import type { ApiContext } from "./base"
import { type RpcEnv, shopContext } from "./context"
import { type RpcErrorBody, rpcOnError } from "./errors"
import { openApiDocument } from "./openapi"
import { shopQuery } from "./shopRoute"

/** Hono RPC app, mounted on `/rpc`. Body in and out is plain JSON (the old `input` / output). */
export const rpcApp = new Hono<RpcEnv>()
  .post("/shop/health", shopContext, getHealth)
  .route("/shop/account", accountRoutes)
  .route("/shop/cart", cartRoutes)
  .route("/shop/checkout", checkoutRoutes)
  .route("/shop/orders", shopOrdersRoutes)
  .route("/shop/reorder", reorderRoutes)
  .route("/shop/downloads", downloadsRoutes)
  .route("/shop/returns", shopReturnsRoutes)
  .route("/shop/uploads", uploadsRoutes)
  .route("/shop/reviews", reviewsRoutes)
  .route("/shop/wishlist", wishlistRoutes)
  .route("/shop/apps", shopAppsRoutes)
  .route("/shop/backInStock", backInStockRoutes)
  .route("/shop/blogComments", blogCommentsRoutes)
  .route("/shop/visits", visitsRoutes)
  .route("/shop/offers", shopOffersRoutes)
  .route("/shop/lock", lockRoutes)
  .route("/admin/admins", adminsRoutes)
  .route("/admin/audit", auditRoutes)
  .route("/admin/channels", channelsRoutes)
  .route("/admin/checkout", adminCheckoutRoutes)
  .route("/admin/companies", companiesRoutes)
  .route("/admin/automations", automationsRoutes)
  .route("/admin/messageTemplates", messageTemplatesRoutes)
  .route("/admin/telegram", telegramRoutes)
  .route("/admin/whatsapp", whatsappRoutes)
  .route("/admin/campaigns", campaignsRoutes)
  .route("/admin/launches", launchesRoutes)
  .route("/admin/offers", offersRoutes)
  .route("/admin/marketing", marketingRoutes)
  .route("/admin/customers", customersRoutes)
  .route("/admin/invites", invitesRoutes)
  .route("/admin/apiKeys", apiKeysRoutes)
  .route("/admin/markets", marketsRoutes)
  .route("/admin/media", mediaRoutes)
  .route("/admin/menus", menusRoutes)
  .route("/admin/notifications", notificationsRoutes)
  .route("/admin/outbox", outboxRoutes)
  .route("/admin/roles", rolesRoutes)
  .route("/admin/system", systemRoutes)
  .route("/admin/pages", pagesRoutes)
  .route("/admin/posts", postsRoutes)
  .route("/admin/postTags", postTagsRoutes)
  .route("/admin/redirects", redirectsRoutes)
  .route("/admin/collections", collectionsRoutes)
  .route("/admin/facets", facetsRoutes)
  .route("/admin/fieldDefinitions", fieldDefinitionsRoutes)
  .route("/admin/contentTypes", contentTypesRoutes)
  .route("/admin/contentEntries", contentEntriesRoutes)
  .route("/admin/recordFields", recordFieldsRoutes)
  .route("/admin/shippingMethods", shippingMethodsRoutes)
  .route("/admin/paymentMethods", paymentMethodsRoutes)
  .route("/admin/paymentCredentials", paymentCredentialsRoutes)
  .route("/admin/promotions", promotionsRoutes)
  .route("/admin/tax", taxRoutes)
  .route("/admin/returns", returnsRoutes)
  .route("/admin/orders", ordersRoutes)
  .route("/admin/reports", reportsRoutes)
  .route("/admin/stock", stockRoutes)
  .route("/admin/draftOrders", draftOrdersRoutes)
  .route("/admin/customerEvents", customerEventsRoutes)
  .route("/admin/savedViews", savedViewsRoutes)
  .route("/admin/stockOrders", stockOrdersRoutes)
  .route("/admin/suppliers", suppliersRoutes)
  .route("/admin/carts", cartsRoutes)
  .route("/admin/priceLists", priceListsRoutes)
  .route("/admin/prices", pricesRoutes)
  .route("/admin/fulfillments", fulfillmentsRoutes)
  .route("/admin/giftCards", adminGiftCardsRoutes)
  .route("/admin/documents", documentsRoutes)
  .route("/admin/payments", paymentsRoutes)
  .route("/admin/products", productsRoutes)
  .route("/admin/themes", themesRoutes)
  .route("/admin/apps", appsRoutes)
  .route("/admin/serviceKeys", serviceKeysRoutes)
  .route("/admin/storeApps", storeAppsRoutes)
  .route("/admin/web", webRoutes)
  .route("/admin/reviews", adminReviewsRoutes)
  .route("/admin/wishlist", adminWishlistRoutes)
  .route("/admin/store", storeRoutes)
  .route("/admin/backInStock", adminBackInStockRoutes)
  .route("/admin/blogComments", adminBlogCommentsRoutes)
  .route("/admin/onboarding", onboardingRoutes)
  .route("/admin/setup", setupRoutes)
  .route("/admin/auth", authRoutes)
  .route("/admin/agent", agentRoutes)
  .route("/admin/agentMemory", agentMemoryRoutes)
  .route("/admin/agents", agentsRoutes)
  .route("/admin", meRoutes)
  .onError(rpcOnError)

/** Public cacheable reads (`GET /api/...`), the only routes `/api/openapi.json` lists. */
export const restApp = new Hono<RpcEnv>()
  .get("/health", shopContext, shopQuery(contract.shop.health), getHealth)
  .route("/catalog", catalogRoutes)
  .onError(rpcOnError)

let document: ReturnType<typeof openApiDocument> | undefined

/** `/api/openapi.json`: built once from the tagged `restApp` routes. */
export function restOpenApi() {
  document ??= openApiDocument(restApp)
  return document
}

/** Typed `hc` surface of the migrated RPC routes. */
export type RpcApp = typeof rpcApp

/** Access meta of every migrated Admin route, keyed by `POST /admin/...`. */
export const rpcAdminRoutes = adminRouteMetas(rpcApp)

const rpcPaths = new Set(rpcApp.routes.filter((r) => r.method === "POST").map((r) => r.path))

/** Router path (`["admin", "menus", "list"]`) → whether the Hono RPC app serves it. */
export function servedByRpcApp(path: readonly string[]): boolean {
  return rpcPaths.has(`/${path.join("/")}`)
}

/**
 * In-process call of a migrated route with an already-resolved request context (the agent's tool
 * calls). The route's own guard runs again, so the caller's session and permission still apply.
 * Errors come back as `RpcError`, the shape the agent registry already reads.
 */
export function rpcInvoker(context: ApiContext): Invoke {
  const app = new Hono<RpcEnv>()
    .use(async (c, next) => {
      c.set("apiContext", context)
      c.set("requestId", context.requestId)
      await next()
    })
    .route("/rpc", rpcApp)
  return async (path, input) => {
    const res = await app.request(`http://rpc.local/rpc/${path.join("/")}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input ?? {}),
    })
    const body = (await res.json()) as unknown
    if (res.ok) return body
    const failure = body as Partial<RpcErrorBody>
    throw new RpcError(failure.code ?? "INTERNAL", {
      message: failure.message,
      data: failure.data,
    })
  }
}
