import type { AfterConfig } from "@openmers/contract/offers"
import { CircleCheck } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { Cost, Photo, ShopButton, Stage } from "./parts"
import { PRODUCTS, type Sample } from "./photos"

const OFFERED: Sample[] = ["sneaker", "cap", "bottle"]

/** The page after an order with the first offer on it, and what a yes or a no brings next. */
export function AfterPicture({ config }: { config: AfterConfig }) {
  const { steps, background, color, accent, accentText } = config
  const [first, ...others] = steps
  if (!first) return <Stage>{null}</Stage>
  const card = { background: background ?? undefined, color: color ?? undefined }
  const cost = (index: number, bp: number) => {
    const { price } = PRODUCTS[OFFERED[index] ?? "mug"]
    return <Cost now={price * (1 - bp / 10_000)} was={price} />
  }
  return (
    <Stage>
      <span className="flex items-center gap-2 font-semibold">
        <CircleCheck className="size-5" />
        {m.pic_thanks()}
      </span>
      <div style={card} className="flex gap-3 rounded-lg border bg-background p-3 shadow-sm">
        <Photo of="sneaker" className={others.length > 1 ? "size-14" : "size-24"} />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="text-xs">
            {m.pic_only_for()} <b className="tabular-nums">29:58</b>
          </span>
          <span className="font-semibold leading-tight">{first.heading}</span>
          <span className="flex items-start justify-between gap-2">
            <span className="truncate text-xs">{first.shipping ? m.pic_shipping() : null}</span>
            {cost(0, first.bp)}
          </span>
        </div>
      </div>
      <ShopButton background={accent} color={accentText}>
        {first.acceptLabel || m.pic_yes()}
      </ShopButton>
      {others.length === 0 ? (
        <span className="text-center text-xs underline">{first.declineLabel || m.pic_no()}</span>
      ) : (
        others.map(({ when, heading, bp }, index) => (
          <div
            key={heading}
            className="flex items-center gap-2 rounded-lg border border-dashed bg-background px-2 py-0.5"
          >
            <span className="shrink-0 text-muted-foreground text-xs">
              {when === "declined" ? m.offers_flow_no() : m.offers_flow_yes()} →
            </span>
            <Photo of={OFFERED[index + 1] ?? "mug"} className="size-8" />
            <span className="min-w-0 flex-1 truncate text-xs">{heading}</span>
            {cost(index + 1, bp)}
          </div>
        ))
      )}
    </Stage>
  )
}
