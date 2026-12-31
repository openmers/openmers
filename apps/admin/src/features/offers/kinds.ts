import type { OfferAudience, OfferKind } from "@openmers/contract/offers"
import { type LucideIcon, Megaphone, ShoppingCart } from "@openmers/ui/icons"
import type { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"

export type Offer = Awaited<ReturnType<typeof rpc.admin.offers.get>>
export type OfferPatch = Partial<Pick<Offer, "name" | "startsAt" | "endsAt">> & {
  config?: Record<string, unknown>
  audience?: Partial<OfferAudience>
}

type Look = {
  title: string
  /** The list of them. */
  many: string
  hint: string
  icon: LucideIcon
  /** Page of the shop the preview opens. */
  previewPath: string
  /** A strip needs less room to be seen. */
  low?: boolean
  /** What the assistant can be asked, to start with. */
  asks: string[]
}

export const OFFER_LOOKS: Record<OfferKind, Look> = {
  banner: {
    title: m.offers_banner(),
    many: m.offers_banners(),
    hint: m.offers_banner_hint(),
    icon: Megaphone,
    low: true,
    previewPath: "/",
    asks: [
      m.offers_ask_colors(),
      m.offers_ask_season(),
      m.offers_ask_countdown(),
      m.offers_ask_shorter(),
    ],
  },
  cart: {
    title: m.offers_cart(),
    many: m.offers_carts(),
    hint: m.offers_cart_hint(),
    icon: ShoppingCart,
    previewPath: "/",
    asks: [m.offers_ask_colors(), m.offers_ask_shipping(), m.offers_ask_suggest()],
  },
}

export const isOfferKind = (kind: string): kind is OfferKind => Object.hasOwn(OFFER_LOOKS, kind)
