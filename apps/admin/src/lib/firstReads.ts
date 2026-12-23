import type { FetchQueryOptions, Query, QueryClient, QueryKey } from "@tanstack/react-query"
import { rpc } from "./api"
import { navEntryOf } from "./breadcrumbs"
import { can, canGlobal } from "./permissions"
import type { Session } from "./session"

type Read = (queryClient: QueryClient) => Promise<void>

/** Answers that came before their screen opened, with the time they came. */
const early = new WeakMap<object, number>()

const read =
  <T, K extends QueryKey>(options: FetchQueryOptions<T, Error, T, K>): Read =>
  async (queryClient) => {
    await queryClient.prefetchQuery(options)
    const query = queryClient.getQueryCache().find({ queryKey: options.queryKey, exact: true })
    if (query?.state.data !== undefined && query.getObserversCount() === 0)
      early.set(query, query.state.dataUpdatedAt)
  }

/** Default `staleTime`: nothing is kept fresh, but a screen does not ask again for an early answer. */
// biome-ignore lint/suspicious/noExplicitAny: the default applies to queries of every type
export const freshFor = (query: Query<any, any, any, any>) =>
  early.get(query) === query.state.dataUpdatedAt ? 5_000 : 0

const { admin } = rpc

/**
 * What a screen asks for when it opens, unfiltered; the input has to equal the screen's own or the
 * answer is not shared (`firstReads.test.tsx` checks each one).
 */
export const screenReads: Record<string, () => Read[]> = {
  "/products": () => [read(admin.products.list.queryOptions({ input: { limit: 20 } }))],
  "/collections": () => [read(admin.collections.list.queryOptions({ input: { limit: 100 } }))],
  "/stock": () => [read(admin.stock.levels.list.queryOptions({ input: { limit: 20 } }))],
  "/gift-cards": () => [read(admin.giftCards.list.queryOptions({ input: {} }))],
  "/pages": () => [read(admin.pages.list.queryOptions({ input: { limit: 100 } }))],
  "/blog": () => [read(admin.posts.list.queryOptions({ input: { limit: 100 } }))],
  "/blog/tags": () => [read(admin.postTags.list.queryOptions({ input: { limit: 100 } }))],
  "/media": () => [read(admin.media.list.queryOptions({ input: { limit: 20 } }))],
  "/promotions": () => [read(admin.promotions.list.queryOptions({ input: { limit: 20 } }))],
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
  "/settings/store": () => [read(admin.store.settings.get.queryOptions())],
  "/settings/channels": () => [read(admin.channels.list.queryOptions())],
  "/settings/markets": () => [read(admin.markets.list.queryOptions())],
  "/settings/prices": () => [read(admin.priceLists.list.queryOptions({ input: {} }))],
  "/settings/menus": () => [read(admin.menus.list.queryOptions({ input: { limit: 50 } }))],
  "/settings/shipping": () => [
    read(admin.shippingMethods.list.queryOptions({ input: { limit: 20 } })),
  ],
  "/settings/payments": () => [
    read(admin.paymentMethods.list.queryOptions({ input: { limit: 20 } })),
  ],
  "/settings/notifications": () => [read(admin.notifications.list.queryOptions())],
}

/** Records opened from a list; the parts of an order need only its id, so they do not wait for it. */
const recordReads: Record<string, (id: string, may: (permission: string) => boolean) => Read[]> = {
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

/**
 * Asks for a screen's data as soon as its link is pointed at or followed, next to loading its code
 * instead of after it. Nothing waits for the answers; the screen reads them from the query cache.
 */
export function startFirstReads(
  queryClient: QueryClient,
  session: Session,
  { pathname, search }: { pathname: string; search: Record<string, unknown> },
) {
  const path = pathname.replace(/\/+$/, "")
  const item = navEntryOf(path)?.item
  if (!item || !session) return
  if (!(item.global ? canGlobal : can)(held(session, item.global), item.permission)) return
  // An address that filters its screen (`/orders?status=to_ship`) opens with another list.
  const filtered = Object.keys(search).some((key) => key !== "embedded")
  const [, list = "", id = ""] = /^(\/[^/]+)\/([a-z]+_[^/]+)$/.exec(path) ?? []
  const may = (permission: string) => can(session.permissions, permission)
  const reads = recordReads[list]?.(id, may) ?? (filtered ? undefined : screenReads[path]?.()) ?? []
  for (const start of reads) void start(queryClient)
}

const held = (session: NonNullable<Session>, global = false) =>
  global ? session.globalPermissions : session.permissions
