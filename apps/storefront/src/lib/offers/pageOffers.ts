import type { OfferPage } from "@openmers/contract/offers"
import { loadOffers, previewOffer, type ShopOffer } from "./loadOffers"
import { isShown, visitorCountry } from "./shownOffers"

type Frame = { request: Request; url: URL }
type Page = Frame & { originPathname: string }

const previews = new WeakMap<Request, Promise<ShopOffer | null>>()

/** Whether the page is in the frame of the admin's preview, or a part of it that the frame asks for. */
export const inPreview = ({ request, url }: Frame) =>
  url.searchParams.get("om_pick") === "1" &&
  ["iframe", "empty"].includes(request.headers.get("sec-fetch-dest") ?? "")

/** What the admin typed and has not saved yet. */
function typedConfig(url: URL): Record<string, unknown> | undefined {
  try {
    const config: unknown = JSON.parse(url.searchParams.get("om_config") ?? "")
    return config && typeof config === "object" ? (config as Record<string, unknown>) : undefined
  } catch {
    return undefined
  }
}

/** The sales tool the admin looks at in its preview; asked once per request. */
export function previewedOffer(page: Frame): Promise<ShopOffer | null> {
  const id = inPreview(page) ? page.url.searchParams.get("om_offer") : null
  if (!id) return Promise.resolve(null)
  const load = previews.get(page.request) ?? previewOffer(id, typedConfig(page.url))
  previews.set(page.request, load)
  return load
}

/** What this page shows this visitor. The previewed one takes the place of others of its kind. */
export async function pageOffers(
  page: Page,
  { kind, lang }: { kind: OfferPage; lang: string },
): Promise<{ offers: ShopOffer[]; previewed: ShopOffer | null }> {
  const [previewed, all] = await Promise.all([previewedOffer(page), loadOffers(page.request)])
  const place = {
    page: kind,
    path: page.originPathname,
    lang,
    country: visitorCountry(page.request.headers),
    now: Date.now(),
  }
  const offers = all.filter((offer) => offer.kind !== previewed?.kind && isShown(offer, place))
  return { offers: previewed ? [...offers, previewed] : offers, previewed }
}
