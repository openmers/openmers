import { OFFER_KINDS } from "@openmers/contract/offers"
import type { FetchInfiniteQueryOptions, FetchQueryOptions, QueryKey } from "@tanstack/react-query"
import { rpc } from "./api"

// biome-ignore lint/suspicious/noExplicitAny: one list holds reads of every type
export type Pages = FetchInfiniteQueryOptions<any, Error, any, any, any>
// biome-ignore lint/suspicious/noExplicitAny: one list holds reads of every type
export type Read = FetchQueryOptions<any, Error, any, any> | Pages
type May = (permission: string) => boolean

const read = <T, K extends QueryKey>(options: FetchQueryOptions<T, Error, T, K>): Read => options

const { admin } = rpc

/**
 * What a screen asks for when it opens, unfiltered; the input has to equal the screen's own or the
 * answer is not shared (`firstReads.test.tsx` checks each one).
 */
export const screenReads: Record<string, (may: May) => Read[]> = {
  "/products": () => [
    read(admin.products.list.queryOptions({ input: { limit: 20 } })),
    read(admin.products.labels.queryOptions()),
  ],
  "/collections": () => [read(admin.collections.list.queryOptions({ input: { limit: 100 } }))],
  "/stock": () => [
    read(admin.stock.levels.list.queryOptions({ input: { limit: 20 } })),
    read(admin.stock.locations.list.queryOptions({ input: {} })),
  ],
  "/orders/drafts": () => [read(admin.draftOrders.list.queryOptions({ input: { limit: 20 } }))],
  "/stock/transfers": () => [
    read(admin.stockOrders.list.queryOptions({ input: { kind: "transfer", limit: 20 } })),
  ],
  "/stock/purchases": () => [
    read(admin.stockOrders.list.queryOptions({ input: { kind: "purchase", limit: 20 } })),
  ],
  "/stock/suppliers": () => [read(admin.suppliers.list.queryOptions({ input: { limit: 100 } }))],
  "/gift-cards": () => [read(admin.giftCards.list.queryOptions({ input: {} }))],
  "/pages": () => [read(admin.pages.list.queryOptions({ input: { limit: 100 } }))],
  "/content": () => [read(admin.contentTypes.list.queryOptions())],
  "/blog": () => [read(admin.posts.list.queryOptions({ input: { limit: 100 } }))],
  "/blog/tags": () => [read(admin.postTags.list.queryOptions({ input: { limit: 100 } }))],
  "/media": () => [
    read(admin.media.list.queryOptions({ input: { limit: 20 } })),
    read(admin.media.folders.queryOptions({ input: {} })),
  ],
  "/promotions": () => [read(admin.promotions.list.queryOptions({ input: { limit: 20 } }))],
  "/automations": () => [read(admin.automations.list.queryOptions({ input: {} }))],
  "/launches": () => [read(admin.launches.list.queryOptions({ input: {} }))],
  "/message-templates": () => [read(admin.messageTemplates.list.queryOptions())],
  "/offers": () => [read(admin.offers.list.queryOptions({ input: {} }))],
  ...Object.fromEntries(
    OFFER_KINDS.map((kind) => [
      `/offers/${kind}`,
      () => [read(admin.offers.list.queryOptions({ input: { kind } }))],
    ]),
  ),
  "/campaigns": () => [read(admin.campaigns.list.queryOptions({ input: {} }))],
  "/orders": () => [
    read(admin.orders.list.queryOptions({ input: { limit: 20 } })),
    read(admin.payments.pendingTransfers.queryOptions()),
    read(admin.payments.methodMismatches.queryOptions()),
  ],
  "/returns": () => [read(admin.returns.list.queryOptions({ input: { limit: 20 } }))],
  "/carts/abandoned": () => [
    read(admin.carts.abandonedList.queryOptions({ input: { limit: 20 } })),
  ],
  "/customers": () => [
    read(admin.customers.list.queryOptions({ input: { limit: 20 } })),
    read(admin.customers.tags.list.queryOptions({ input: {} })),
  ],
  "/companies": () => [read(admin.companies.list.queryOptions({ input: { limit: 20 } }))],
  "/settings/store": () => [
    read(admin.store.settings.get.queryOptions()),
    read(admin.store.lock.get.queryOptions()),
    read(admin.store.addresses.get.queryOptions()),
  ],
  "/settings/channels": () => [read(admin.channels.list.queryOptions())],
  "/settings/custom-fields": () => [read(admin.fieldDefinitions.list.queryOptions({ input: {} }))],
  "/settings/markets": () => [read(admin.markets.list.queryOptions())],
  "/settings/prices": () => [read(admin.priceLists.list.queryOptions({ input: {} }))],
  "/settings/menus": () => [read(admin.menus.list.queryOptions({ input: { limit: 50 } }))],
  "/settings/shipping": () => [
    read(admin.shippingMethods.optionsGet.queryOptions()),
    read(admin.shippingMethods.list.queryOptions({ input: { limit: 20 } })),
  ],
  "/settings/payments": () => [
    read(admin.paymentMethods.list.queryOptions({ input: { limit: 20 } })),
  ],
  "/agents": () => [
    read(admin.agents.list.queryOptions()),
    read(admin.agents.templates.queryOptions()),
  ],
  "/agent-drafts": () => [
    read(admin.agent.drafts.list.queryOptions()),
    read(admin.agent.drafts.recoverable.queryOptions()),
  ],
  "/settings/audit": () => [read(admin.audit.list.queryOptions({ input: { limit: 20 } }))],
  "/settings/outbox": () => [
    read(admin.outbox.list.queryOptions({ input: { limit: 20, status: "dead" } })),
  ],
  "/settings/system": () => [read(admin.system.status.queryOptions())],
  "/settings/stock": () => [
    read(admin.stock.settings.get.queryOptions()),
    read(admin.stock.locations.list.queryOptions({ input: {} })),
  ],
  "/settings/facets": () => [read(admin.facets.list.queryOptions({ input: { limit: 20 } }))],
  "/settings/redirects": () => [read(admin.redirects.list.queryOptions({ input: { limit: 20 } }))],
  "/settings/tax": () => [
    read(admin.tax.external.get.queryOptions()),
    read(admin.tax.categories.list.queryOptions({ input: {} })),
    read(admin.tax.presets.list.queryOptions({ input: {} })),
  ],
  "/settings/policies": (may) => [
    read(admin.pages.policies.list.queryOptions()),
    ...(may("settings:read") ? [read(admin.returns.settings.get.queryOptions())] : []),
  ],
  "/settings/returns": () => [read(admin.returns.settings.get.queryOptions())],
  "/settings/wishlist": () => [read(admin.wishlist.settings.get.queryOptions())],
  "/settings/agent-memory": () => [read(admin.agentMemory.list.queryOptions())],
  "/settings/agent-usage": () => [read(admin.agent.usage.get.queryOptions())],
  "/settings/back-in-stock": (may) => [
    read(admin.backInStock.settings.get.queryOptions()),
    ...(may("stock:read")
      ? [
          admin.backInStock.subscriptions.demand.infiniteOptions({
            input: () => ({ limit: 50 }),
            initialPageParam: undefined,
            getNextPageParam: () => undefined,
          }),
        ]
      : []),
  ],
  "/settings/cart-reminder": () => [read(admin.carts.reminder.get.queryOptions())],
  "/settings/roles": () => [read(admin.roles.list.queryOptions())],
  "/settings/admins": () => [read(admin.admins.list.queryOptions())],
  "/settings/api-keys": () => [read(admin.apiKeys.list.queryOptions())],
  "/settings/apps": () => [
    read(admin.apps.list.queryOptions()),
    read(admin.storeApps.list.queryOptions()),
    read(admin.serviceKeys.list.queryOptions({ input: {} })),
  ],
  "/settings/theme": () => [read(admin.themes.state.queryOptions())],
  "/settings/languages": () => [read(admin.channels.list.queryOptions())],
  "/settings/translations": () => [read(admin.store.texts.list.queryOptions())],
  "/settings/customer-events": () => [read(admin.customerEvents.get.queryOptions())],
  "/settings/checkout-fields": () => [
    read(admin.checkout.fields.get.queryOptions()),
    read(admin.checkout.options.get.queryOptions()),
  ],
  "/blog/comments": (may) => [
    read(admin.blogComments.list.queryOptions({ input: { status: "pending", limit: 50 } })),
    ...(may("settings:read") ? [read(admin.blogComments.settings.get.queryOptions())] : []),
  ],
  "/reviews": (may) => [
    read(admin.reviews.list.queryOptions({ input: { limit: 20, status: "pending" } })),
    ...(may("settings:read") ? [read(admin.reviews.settings.get.queryOptions())] : []),
  ],
  "/settings/notifications": () => [read(admin.notifications.list.queryOptions())],
  "/settings/telegram": () => [read(admin.telegram.status.queryOptions())],
  "/settings/whatsapp": () => [read(admin.whatsapp.status.queryOptions())],
}

/** Records opened from a list; the parts of an order need only its id, so they do not wait for it. */
export const recordReads: Record<string, (id: string, may: May) => Read[]> = {
  "/products": (publicId, may) => [
    read(admin.products.get.queryOptions({ input: { publicId } })),
    read(admin.products.media.get.queryOptions({ input: { publicId } })),
    read(admin.products.related.get.queryOptions({ input: { publicId } })),
    // The choices of its cards, the same for every product.
    read(admin.products.list.queryOptions({ input: { limit: 10 } })),
    read(admin.facets.list.queryOptions({ input: { limit: 100 } })),
    ...(may("prices:read") ? [read(admin.priceLists.list.queryOptions({ input: {} }))] : []),
    ...(may("stock:read") ? [read(admin.stock.locations.list.queryOptions({ input: {} }))] : []),
    ...(may("channels:read") ? [read(admin.channels.list.queryOptions())] : []),
    ...(may("products:write") ? [read(admin.tax.categories.list.queryOptions({ input: {} }))] : []),
    ...(may("products:write") && may("media:read")
      ? [read(admin.media.list.queryOptions({ input: { limit: 100, mime: "image/" } }))]
      : []),
  ],
  "/orders": (id) => [
    read(admin.orders.get.queryOptions({ input: { id } })),
    read(admin.orders.steps.queryOptions({ input: { id } })),
    read(admin.orders.notes.list.queryOptions({ input: { orderId: id } })),
    read(admin.orders.entitlements.list.queryOptions({ input: { orderId: id } })),
    read(admin.fulfillments.list.queryOptions({ input: { orderId: id } })),
    read(admin.returns.list.queryOptions({ input: { orderId: id } })),
  ],
  "/customers": (id) => [
    read(admin.customers.get.queryOptions({ input: { id } })),
    read(admin.customers.notes.list.queryOptions({ input: { customerId: id } })),
    read(admin.customers.credit.get.queryOptions({ input: { customerId: id } })),
  ],
  "/pages": (publicId) => [read(admin.pages.get.queryOptions({ input: { publicId } }))],
  "/promotions": (publicId) => [read(admin.promotions.get.queryOptions({ input: { publicId } }))],
}
