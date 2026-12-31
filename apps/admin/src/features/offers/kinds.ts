import type { OfferAudience, OfferKind } from "@openmers/contract/offers"
import {
  CircleCheck,
  Gift,
  Layers,
  ListChecks,
  type LucideIcon,
  Megaphone,
  MessageSquareText,
  ShoppingCart,
} from "@openmers/ui/icons"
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
  /** Page of the shop the preview opens; the front page unless it says another. */
  previewPath?: (publicId: string) => string
  /** Its discount is for every buyer, so there is nobody to choose. */
  forAll?: boolean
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
    asks: [m.offers_ask_colors(), m.offers_ask_shipping(), m.offers_ask_suggest()],
  },
  bundle: {
    title: m.offers_bundle(),
    many: m.offers_bundles(),
    hint: m.offers_bundle_hint(),
    icon: Layers,
    forAll: true,
    previewPath: (publicId) => `/offer/${publicId}`,
    asks: [m.offers_ask_colors(), m.offers_ask_bundle_best(), m.offers_ask_bundle_step()],
  },
  upsell: {
    title: m.offers_upsell(),
    many: m.offers_upsells(),
    hint: m.offers_upsell_hint(),
    icon: ListChecks,
    forAll: true,
    previewPath: (publicId) => `/offer/${publicId}`,
    asks: [m.offers_ask_colors(), m.offers_ask_upsell_items(), m.offers_ask_upsell_off()],
  },
  gift: {
    title: m.offers_gift(),
    many: m.offers_gifts(),
    hint: m.offers_gift_hint(),
    icon: Gift,
    forAll: true,
    previewPath: (publicId) => `/offer/${publicId}`,
    asks: [m.offers_ask_colors(), m.offers_ask_gift_from(), m.offers_ask_season()],
  },
  after: {
    title: m.offers_after(),
    many: m.offers_afters(),
    hint: m.offers_after_hint(),
    icon: CircleCheck,
    forAll: true,
    previewPath: (publicId) => `/offer/${publicId}`,
    asks: [m.offers_ask_colors(), m.offers_ask_after_items(), m.offers_ask_after_second()],
  },
  popup: {
    title: m.offers_popup(),
    many: m.offers_popups(),
    hint: m.offers_popup_hint(),
    icon: MessageSquareText,
    asks: [
      m.offers_ask_colors(),
      m.offers_ask_popup_off(),
      m.offers_ask_popup_exit(),
      m.offers_ask_popup_teaser(),
    ],
  },
}

export const isOfferKind = (kind: string): kind is OfferKind => Object.hasOwn(OFFER_LOOKS, kind)
