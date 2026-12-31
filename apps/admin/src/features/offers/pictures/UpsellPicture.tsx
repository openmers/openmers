import type { UpsellConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { Check } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { Cost, Photo, ShopButton, Stage } from "./parts"
import { PRODUCTS, type Sample } from "./photos"

const EXTRAS: Sample[] = ["cap", "bottle", "tote"]

/** Extras above the add to cart button; the first one is ticked. */
export function UpsellPicture({ config }: { config: UpsellConfig }) {
  const { heading, layout, control, accent } = config
  const scroll = layout === "scroll"
  const strong = { background: accent ?? undefined, borderColor: accent ?? undefined }
  const border = { borderColor: accent ?? undefined }
  return (
    <Stage>
      {heading ? <span className="font-semibold">{heading}</span> : null}
      <div className={cn("flex gap-2", !scroll && "flex-col")}>
        {EXTRAS.map((name, index) => {
          const on = index === 0
          const { price } = PRODUCTS[name]
          return (
            <div
              key={name}
              style={on ? border : undefined}
              className={cn(
                "flex gap-3 rounded-lg border-2 bg-background p-2",
                scroll ? "w-32 shrink-0 flex-col" : "items-center",
                on && "border-foreground",
              )}
            >
              <Photo of={name} className={scroll ? "aspect-square w-full" : "size-11"} />
              <span className="min-w-0 flex-1 truncate font-medium">{PRODUCTS[name].name}</span>
              <span className="flex items-center justify-between gap-3">
                <Cost now={price * 0.9} was={price} className={cn(scroll && "items-start")} />
                {control === "switch" ? (
                  <span
                    style={on ? strong : undefined}
                    className={cn(
                      "flex h-5 w-9 items-center rounded-full bg-border p-0.5",
                      on && "justify-end bg-foreground",
                    )}
                  >
                    <span className="size-4 rounded-full bg-background" />
                  </span>
                ) : (
                  <span
                    style={on ? strong : undefined}
                    className={cn(
                      "grid size-4 place-items-center rounded-sm border",
                      on && "border-foreground bg-foreground text-background",
                    )}
                  >
                    {on ? <Check className="size-3" /> : null}
                  </span>
                )}
              </span>
            </div>
          )
        })}
      </div>
      <ShopButton>{m.pic_add()}</ShopButton>
    </Stage>
  )
}
