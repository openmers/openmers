import type { CartConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { Check, X } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { Photo, ShopButton, ShopPage, useMoney } from "./parts"
import { PRODUCTS, type Sample } from "./photos"

const LINES: Sample[] = ["tote", "shirt"]

/** The shop with the cart slid in over it. */
export function CartPicture({ config }: { config: CartConfig }) {
  const { background, color, topText, note, title, checkoutLabel } = config
  const money = useMoney()
  const panel = { background: background ?? undefined, color: color ?? undefined }
  const sum = LINES.reduce((total, name) => total + PRODUCTS[name].price, 0)
  return (
    <ShopPage
      over={
        <div
          style={panel}
          className="ms-auto flex h-full w-60 flex-col gap-1.5 bg-background p-3 text-xs shadow-xl"
        >
          <span className="flex items-center justify-between font-semibold text-sm">
            {title || m.pic_cart()} ({LINES.length})
            <X className="size-4" />
          </span>
          {topText ? (
            <span className="-mx-3 shrink-0 truncate bg-current/10 px-3 py-1 text-center">
              <span>{topText}</span>
            </span>
          ) : null}
          <Progress config={config} />
          {LINES.map((name) => (
            <span key={name} className="flex items-center gap-2">
              <Photo of={name} className="size-8" />
              <span className="min-w-0 flex-1 truncate font-medium">{PRODUCTS[name].name}</span>
              {money(PRODUCTS[name].price)}
            </span>
          ))}
          <span className="mt-auto flex shrink-0 justify-between border-current/15 border-t pt-2 font-semibold">
            <span>{m.subtotal()}</span>
            {money(sum)}
          </span>
          {note ? <span className="text-center opacity-70">{note}</span> : null}
          <ShopButton background={config.buttonColor} color={config.buttonTextColor}>
            {checkoutLabel || m.checkout()}
          </ShopButton>
        </div>
      }
    />
  )
}

/** How far the two pieces in the cart are on the way to its rewards. */
function Progress({ config: { tiers, accent, progressLook } }: { config: CartConfig }) {
  const next = tiers.find(({ at }) => at > LINES.length)
  if (!next) return null
  const strong = { background: accent ?? undefined }
  const reached = (at: number) => at <= LINES.length
  return (
    <span className="flex flex-col gap-1.5">
      <span className="text-center">
        {m.pic_left({ count: next.at - LINES.length, reward: next.label })}
      </span>
      {progressLook === "segments" ? (
        <span className="flex gap-1">
          {tiers.map(({ at }) => (
            <span
              key={at}
              style={reached(at) ? strong : undefined}
              className={cn(
                "h-2 flex-1 rounded-full",
                reached(at) ? "bg-foreground" : "bg-current/15",
              )}
            />
          ))}
        </span>
      ) : (
        <span className="h-2 overflow-hidden rounded-full bg-current/15">
          <span style={strong} className="block h-full w-1/2 rounded-full bg-foreground" />
        </span>
      )}
      <span className="flex justify-between gap-2">
        {tiers.map(({ at, label }) => (
          <span key={at} className={cn("flex items-center gap-1", !reached(at) && "opacity-60")}>
            {progressLook === "steps" || reached(at) ? (
              <span className="grid size-3.5 place-items-center rounded-full border border-current">
                {reached(at) ? <Check className="size-2.5" /> : null}
              </span>
            ) : null}
            {label}
          </span>
        ))}
      </span>
    </span>
  )
}
