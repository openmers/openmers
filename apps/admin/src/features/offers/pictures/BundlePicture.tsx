import { type BundleConfig, bundlePrice, setPriceOf } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { Check, Plus } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { Cost, Heading, Photo, ShopButton, Stage } from "./parts"
import { PRODUCTS, type Sample } from "./photos"

/** The offer as buyers see it on the page of a product. */
export function BundlePicture({ config }: { config: BundleConfig }) {
  const { mode, heading, accent, accentText } = config
  const Offer = mode === "quantity" ? Choices : mode === "set" ? Together : Mix
  return (
    <Stage>
      {heading ? <Heading>{heading}</Heading> : null}
      <Offer config={config} />
      <ShopButton background={accent} color={accentText}>
        {mode === "set" ? m.pic_add_set() : m.pic_add()}
      </ShopButton>
    </Stage>
  )
}

const UNIT = PRODUCTS.shirt.price

function Choices({ config: { tiers, layout } }: { config: BundleConfig }) {
  const grid = layout === "grid"
  const chosen = Math.max(
    0,
    tiers.findIndex(({ selected }) => selected),
  )
  return (
    <div className={cn("gap-3", grid ? "grid grid-cols-2" : "flex flex-col")}>
      {tiers.map((tier, index) => {
        const { quantity, badge, subtitle } = tier
        const was = UNIT * quantity
        const now = bundlePrice(tier, UNIT)
        const saved = Math.round((1 - now / was) * 100)
        const on = index === chosen
        return (
          <div
            key={quantity}
            className={cn(
              "relative flex gap-3 rounded-lg border-2 bg-background px-3 py-2",
              grid ? "flex-col items-center py-4 text-center" : "items-center",
              on && "border-foreground",
            )}
          >
            {badge ? (
              <span className="absolute end-2 -top-2.5 max-w-full truncate rounded-full bg-foreground px-2 py-px font-medium text-background text-xs leading-4">
                {badge}
              </span>
            ) : null}
            {grid ? (
              <span className="flex gap-1">
                {Array.from({ length: quantity }, (_, piece) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a drawing, its pieces never move
                  <Photo key={piece} of="shirt" className="size-14" />
                ))}
              </span>
            ) : (
              <span
                className={cn(
                  "grid size-4 shrink-0 place-items-center rounded-full border",
                  on && "border-foreground",
                )}
              >
                {on ? <span className="size-2 rounded-full bg-foreground" /> : null}
              </span>
            )}
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{m.pic_pieces({ count: quantity })}</span>
              <span className="truncate text-muted-foreground text-xs">
                {saved > 0 ? m.pic_save({ percent: saved }) : m.pic_standard()}
                {subtitle ? `, ${subtitle}` : ""}
              </span>
            </span>
            <Cost now={now} was={was} className={grid ? "items-center" : undefined} />
          </div>
        )
      })}
    </div>
  )
}

const SET: Sample[] = ["hoodie", "cap", "tote"]

function Together({ config: { tiers } }: { config: BundleConfig }) {
  const was = SET.reduce((sum, name) => sum + PRODUCTS[name].price, 0)
  const [tier] = tiers
  return (
    <div className="flex flex-col gap-3 rounded-lg border-2 border-foreground bg-background p-3">
      <div className="flex items-center justify-between gap-1">
        {SET.map((name, index) => (
          <span key={name} className="contents">
            {index > 0 ? <Plus className="size-4 shrink-0 text-muted-foreground" /> : null}
            <span className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs">
              <Photo of={name} className="aspect-square w-full max-w-20" />
              <span className="max-w-full truncate">{PRODUCTS[name].name}</span>
            </span>
          </span>
        ))}
      </div>
      <div className="flex items-center justify-between border-t pt-2">
        <span className="text-xs">{m.pic_save({ percent: (tier?.bp ?? 0) / 100 })}</span>
        <Cost now={tier ? setPriceOf(tier, was) : was} was={was} />
      </div>
    </div>
  )
}

const MIX: Sample[] = ["mug", "candle", "bottle", "shirt", "cap", "sneaker"]
const PICKED: Sample[] = ["mug", "bottle", "cap"]

function Mix({ config: { tiers } }: { config: BundleConfig }) {
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        {MIX.map((name) => {
          const on = PICKED.includes(name)
          return (
            <span
              key={name}
              className={cn(
                "relative rounded-lg border-2 bg-background p-1",
                on && "border-foreground",
              )}
            >
              <Photo of={name} className="mx-auto h-14" />
              {on ? (
                <span className="absolute end-1 top-1 grid size-4 place-items-center rounded-full bg-foreground text-background">
                  <Check className="size-3" />
                </span>
              ) : null}
            </span>
          )
        })}
      </div>
      <div className="flex flex-col text-center text-xs">
        {tiers.map(({ quantity, bp }) => (
          <span key={quantity}>{m.pic_from({ count: quantity, percent: bp / 100 })}</span>
        ))}
      </div>
    </>
  )
}
