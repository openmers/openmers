import { type BannerConfig, DECOR_SHAPES, DECOR_SPOTS } from "@openmers/contract/offers"
import { cn, formatMoney } from "@openmers/ui"
import type { ReactNode } from "react"
import { useChannelCurrency } from "../../../lib/useChannelCurrency"
import { m } from "../../../paraglide/messages.js"
import { PRODUCTS, type Sample } from "./photos"

export function Photo({ of, className }: { of: Sample; className?: string }) {
  return (
    <img
      src={PRODUCTS[of].src}
      alt=""
      loading="lazy"
      className={cn("shrink-0 rounded-md bg-muted object-cover", className)}
    />
  )
}

/** Prices as the shop writes them. */
export function useMoney() {
  const currency = useChannelCurrency() ?? "USD"
  return (amount: number) => formatMoney(Math.round(amount), currency)
}

/** What it costs, and what it cost before. */
export function Cost({ now, was, className }: { now: number; was?: number; className?: string }) {
  const money = useMoney()
  return (
    <span className={cn("flex shrink-0 flex-col items-end tabular-nums", className)}>
      <span className="font-semibold">{money(now)}</span>
      {was !== undefined && was > now ? <s className="text-xs opacity-60">{money(was)}</s> : null}
    </span>
  )
}

/** Heading of an offer between two lines. */
export function Heading({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="font-semibold">{children}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  )
}

/** The button of the shop, as wide as its box. */
export function ShopButton({
  children,
  background,
  color,
}: {
  children: ReactNode
  background?: string | null
  color?: string | null
}) {
  const look = { background: background ?? undefined, color: color ?? undefined }
  return (
    <span
      style={look}
      className="block shrink-0 truncate rounded-md bg-foreground px-3 py-2 text-center font-medium text-background"
    >
      {children}
    </span>
  )
}

/** Room for one part of a page, in the middle of a quiet ground. */
export function Stage({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden
      className="flex h-80 items-center justify-center overflow-hidden rounded-lg bg-muted p-4 text-foreground text-sm"
    >
      <div className="flex w-full max-w-88 flex-col gap-3">{children}</div>
    </div>
  )
}

const SHELF: Sample[] = ["tote", "sneaker", "hoodie", "mug", "cap", "candle"]

/** A whole page of a small shop, with something on `top` of it or `over` it. */
export function ShopPage({ top, over }: { top?: ReactNode; over?: ReactNode }) {
  const money = useMoney()
  return (
    <div
      aria-hidden
      className="relative flex h-80 flex-col overflow-hidden rounded-lg border bg-background text-foreground text-sm"
    >
      {top}
      <div className="flex items-center justify-between px-4 py-3">
        <span className="font-semibold">{m.store()}</span>
        <span className="text-muted-foreground text-xs">{m.pic_cart()}</span>
      </div>
      <div className="grid grid-cols-3 gap-3 px-4">
        {SHELF.map((name) => (
          <div key={name} className="flex min-w-0 flex-col gap-1 text-xs">
            <Photo of={name} className="aspect-square w-full" />
            <span className="truncate font-medium">{PRODUCTS[name].name}</span>
            <span className="text-muted-foreground">{money(PRODUCTS[name].price)}</span>
          </div>
        ))}
      </div>
      {over ? <div className="absolute inset-0 flex bg-foreground/45">{over}</div> : null}
    </div>
  )
}

/** The small drawings a banner or a pop-up has behind its text. */
export function Decor({ of }: { of: BannerConfig["decor"] }) {
  if (of === "none") return null
  const line = of === "snow"
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full opacity-30">
      {DECOR_SPOTS.map(({ x, y, size, turn }) => (
        <svg key={x} x={x} y={y} width={size} height={size} viewBox="0 0 24 24" overflow="visible">
          <title>{of}</title>
          <path
            d={DECOR_SHAPES[of]}
            fill={line ? "none" : "currentColor"}
            stroke={line ? "currentColor" : undefined}
            strokeWidth={line ? 1.8 : undefined}
            strokeLinecap="round"
            transform={of === "confetti" ? `rotate(${turn} 12 12)` : undefined}
          />
        </svg>
      ))}
    </svg>
  )
}
