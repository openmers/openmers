import type { GiftConfig } from "@openmers/contract/offers"
import { m } from "../../../paraglide/messages.js"
import { Cost, Photo, ShopButton, Stage, useMoney } from "./parts"
import { PRODUCTS } from "./photos"

/** The gift told under the button of a product. */
export function GiftPicture({ config }: { config: GiftConfig }) {
  const { heading, subtitle, badge, at, background, color, accent, accentText } = config
  const money = useMoney()
  const card = {
    background: background ?? undefined,
    color: color ?? undefined,
    borderColor: accent ?? undefined,
  }
  const strong = { background: accent ?? undefined, color: accentText ?? undefined }
  return (
    <Stage>
      <div className="flex items-center gap-3">
        <Photo of="hoodie" className="size-24 bg-background" />
        <span className="min-w-0 flex-1 font-semibold text-base">{PRODUCTS.hoodie.name}</span>
        <Cost now={PRODUCTS.hoodie.price} />
      </div>
      <ShopButton>{m.pic_add()}</ShopButton>
      <div style={card} className="flex items-center gap-3 rounded-lg border-2 bg-background p-3">
        <Photo of="mug" className="size-14" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">{heading || m.offers_gift()}</span>
          <span className="text-xs opacity-80">
            {subtitle || (at > 1 ? m.pic_gift_at({ count: at }) : m.pic_gift_now())}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span
            style={strong}
            className="rounded-full bg-foreground px-2 py-0.5 font-medium text-background text-xs"
          >
            {badge || m.free()}
          </span>
          <s className="text-xs opacity-60">{money(PRODUCTS.mug.price)}</s>
        </span>
      </div>
    </Stage>
  )
}
