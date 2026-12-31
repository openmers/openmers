import {
  OFFER_TEMPLATES,
  type OfferConfig,
  type OfferKind,
  parseOfferConfig,
} from "@openmers/contract/offers"
import { Plus } from "@openmers/ui/icons"
import type { ReactNode } from "react"
import { getLocale } from "../../paraglide/runtime.js"
import { AfterPicture } from "./pictures/AfterPicture"
import { BannerPicture } from "./pictures/BannerPicture"
import { BundlePicture } from "./pictures/BundlePicture"
import { CartPicture } from "./pictures/CartPicture"
import { GiftPicture } from "./pictures/GiftPicture"
import { PopupPicture } from "./pictures/PopupPicture"
import { UpsellPicture } from "./pictures/UpsellPicture"

const PICTURES: { [K in OfferKind]: (config: OfferConfig<K>) => ReactNode } = {
  banner: (config) => <BannerPicture config={config} />,
  cart: (config) => <CartPicture config={config} />,
  bundle: (config) => <BundlePicture config={config} />,
  upsell: (config) => <UpsellPicture config={config} />,
  gift: (config) => <GiftPicture config={config} />,
  after: (config) => <AfterPicture config={config} />,
  popup: (config) => <PopupPicture config={config} />,
}

/** Ready ones of a kind in the language of the admin; what is made of one is in the shop's. */
export const readyOnes = (kind: OfferKind) => OFFER_TEMPLATES[kind](getLocale())

/** What buyers will see of a ready sales tool, with made-up products; a plus for an empty one. */
export function TemplatePicture({ kind, id }: { kind: OfferKind; id: string }) {
  const ready = readyOnes(kind).find((one) => one.id === id)
  if (!ready) {
    return (
      <div
        aria-hidden
        className="grid h-80 w-full place-items-center rounded-lg border border-dashed bg-muted/50 text-muted-foreground"
      >
        <Plus className="size-10" />
      </div>
    )
  }
  const draw = PICTURES[kind] as (config: unknown) => ReactNode
  return draw(parseOfferConfig(kind, ready.config))
}
