import type { OfferConfig, OfferKind } from "@openmers/contract/offers"
import { createShopApi, type ShopClient } from "../api"

export type ShopOffer = Awaited<ReturnType<ShopClient["catalog"]["offers"]>>["items"][number]
export type OfferOf<K extends OfferKind> = Omit<ShopOffer, "config" | "kind"> & {
  kind: K
  config: OfferConfig<K>
}

const loads = new WeakMap<Request, Promise<ShopOffer[]>>()

/** The shop's live sales tools, asked once per request. A failure leaves the page without them. */
export function loadOffers(request: Request, api: ShopClient = createShopApi()) {
  const started = loads.get(request)
  if (started) return started
  const load = api.catalog.offers().then(
    ({ items }) => items,
    () => [],
  )
  loads.set(request, load)
  return load
}

/** The one the admin looks at right now, live or not; only its preview frame asks. */
export async function previewOffer(
  id: string,
  config?: Record<string, unknown>,
): Promise<ShopOffer | null> {
  return createShopApi()
    .offers.preview({ id, config })
    .then(
      ({ item }) => item,
      () => null,
    )
}

export const offersOf = <K extends OfferKind>(offers: ShopOffer[], kind: K) =>
  offers.filter((offer) => offer.kind === kind) as unknown as OfferOf<K>[]
