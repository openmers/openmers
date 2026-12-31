import type { BannerConfig } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { Copy } from "@openmers/ui/icons"
import { Decor, ShopPage } from "./parts"

const HEIGHT = { slim: "py-2 text-xs", normal: "py-3 text-sm", large: "py-5 text-base" }

/** The shop with the strip at the top of it. */
export function BannerPicture({ config }: { config: BannerConfig }) {
  const { text, code, buttonLabel, countdown, size, decor, ticker, ...look } = config
  const { background, backgroundEnd, color, buttonColor, buttonTextColor } = look
  const bar = {
    background:
      background && backgroundEnd
        ? `linear-gradient(90deg, ${background}, ${backgroundEnd})`
        : (background ?? undefined),
    color: color ?? undefined,
  }
  const button = { background: buttonColor ?? undefined, color: buttonTextColor ?? undefined }
  return (
    <ShopPage
      top={
        <div
          style={bar}
          className={cn(
            "relative flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-2 overflow-hidden bg-foreground px-4 text-center font-medium text-background",
            HEIGHT[size],
          )}
        >
          <Decor of={decor} />
          {ticker ? (
            <span className="whitespace-nowrap">{Array(6).fill(text).join("   •   ")}</span>
          ) : (
            <span>{text}</span>
          )}
          {countdown.kind === "none" ? null : (
            <span className="font-semibold tabular-nums">05:12:40</span>
          )}
          {code ? (
            <span className="flex items-center gap-1.5 rounded border border-current border-dashed px-2 py-0.5 text-xs">
              {code}
              <Copy className="size-3" />
            </span>
          ) : null}
          {buttonLabel ? (
            <span
              style={button}
              className="rounded-md bg-background px-2.5 py-1 text-foreground text-xs"
            >
              {buttonLabel}
            </span>
          ) : null}
        </div>
      }
    />
  )
}
