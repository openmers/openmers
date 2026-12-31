import { type OfferConfig, type OfferKind, parseOfferConfig } from "@openmers/contract/offers"
import type { ReactNode } from "react"
import { AfterPicture } from "./AfterPicture"
import { BannerPicture } from "./BannerPicture"
import { BundlePicture } from "./BundlePicture"
import { CartPicture } from "./CartPicture"
import { GiftPicture } from "./GiftPicture"
import { PopupPicture } from "./PopupPicture"
import { UpsellPicture } from "./UpsellPicture"

const PICTURES: { [K in OfferKind]: (config: OfferConfig<K>) => ReactNode } = {
  banner: (config) => <BannerPicture config={config} />,
  cart: (config) => <CartPicture config={config} />,
  bundle: (config) => <BundlePicture config={config} />,
  upsell: (config) => <UpsellPicture config={config} />,
  gift: (config) => <GiftPicture config={config} />,
  after: (config) => <AfterPicture config={config} />,
  popup: (config) => <PopupPicture config={config} />,
}

/** A drawing of a ready sales tool, so it is known at a glance. */
export function TemplatePicture({
  kind,
  config,
}: {
  kind: OfferKind
  config: Record<string, unknown>
}) {
  const draw = PICTURES[kind] as (config: unknown) => ReactNode
  return draw(parseOfferConfig(kind, config))
}
