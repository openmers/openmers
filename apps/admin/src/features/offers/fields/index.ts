import type { OfferKind } from "@openmers/contract/offers"
import { bannerFields } from "./banner"
import { bundleFields } from "./bundle"
import { cartFields } from "./cart"
import type { OfferFieldGroup } from "./types"

export type { OfferField } from "./types"

/** The settings of each kind, as the form shows them. */
export const OFFER_FIELDS: Record<OfferKind, OfferFieldGroup[]> = {
  banner: bannerFields,
  cart: cartFields,
  bundle: bundleFields,
}
