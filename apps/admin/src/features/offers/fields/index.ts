import type { OfferKind } from "@openmers/contract/offers"
import { afterFields } from "./after"
import { bannerFields } from "./banner"
import { bundleFields } from "./bundle"
import { cartFields } from "./cart"
import { giftFields } from "./gift"
import { popupFields } from "./popup"
import type { OfferFieldGroup } from "./types"
import { upsellFields } from "./upsell"

export type { OfferField } from "./types"

/** The settings of each kind, as the form shows them. */
export const OFFER_FIELDS: Record<OfferKind, OfferFieldGroup[]> = {
  banner: bannerFields,
  cart: cartFields,
  bundle: bundleFields,
  upsell: upsellFields,
  gift: giftFields,
  popup: popupFields,
  after: afterFields,
}
