import { asksEmail, type PopupConfig, sliceColor, slicePath } from "@openmers/contract/offers"
import { cn } from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { m } from "../../../paraglide/messages.js"
import { getLocale } from "../../../paraglide/runtime.js"
import { Decor, Photo, ShopButton, ShopPage, useMoney } from "./parts"
import { PRODUCTS, type Sample } from "./photos"

const PLACE = {
  center: "m-auto w-11/12 max-w-72 rounded-xl",
  corner: "mt-auto me-3 mb-3 ms-auto w-56 rounded-xl",
  full: "size-full justify-center",
}
const GOES_WITH: Sample[] = ["cap", "bottle", "tote"]

/** The window over the shop, as it opens. */
export function PopupPicture({ config }: { config: PopupConfig }) {
  const { type, place, heading, text, badge, countdown, background, color, accent, decor } = config
  const tint = accent && `linear-gradient(color-mix(in srgb, ${accent} 20%, white), white 80%)`
  const box = {
    "--offer-accent": accent ?? "var(--foreground)",
    background: background ?? tint ?? undefined,
    color: color ?? undefined,
  }
  const wheel = type === "wheel"
  return (
    <ShopPage
      over={
        <div
          style={box}
          className={cn(
            "relative flex items-center gap-4 overflow-hidden bg-background p-4 shadow-xl",
            wheel ? "m-auto w-11/12 max-w-96 rounded-xl" : ["flex-col", PLACE[place]],
          )}
        >
          <Decor of={decor} />
          {type === "age" ? null : <X className="absolute end-2 top-2 size-4 opacity-60" />}
          {wheel ? <Wheel prizes={config.prizes} /> : null}
          {type === "message" && config.imagePlace === "top" ? (
            <Photo of="sneaker" className="-mt-4 h-24 w-72 max-w-none rounded-none" />
          ) : null}
          <div className="flex w-full min-w-0 max-w-72 flex-1 flex-col justify-center gap-2 text-center">
            {badge ? <span className="font-medium text-xs">{badge}</span> : null}
            <span className="text-balance font-bold text-base leading-tight">{heading}</span>
            {text ? <span className="text-balance text-xs opacity-80">{text}</span> : null}
            {countdown.kind === "none" ? null : (
              <span className="font-bold text-lg tabular-nums">14:59</span>
            )}
            <Body config={config} />
          </div>
        </div>
      }
    />
  )
}

/** What the visitor does in it. */
function Body({ config }: { config: PopupConfig }) {
  const { type, answers, buttonLabel, declineLabel, accent, accentText, minAge } = config
  const money = useMoney()
  if (type === "products") {
    return (
      <span className="grid grid-cols-3 gap-2 text-xs">
        {GOES_WITH.map((name) => (
          <span key={name} className="flex min-w-0 flex-col gap-1">
            <Photo of={name} className="aspect-square w-full" />
            <span className="truncate">{PRODUCTS[name].name}</span>
            <b>{money(PRODUCTS[name].price)}</b>
          </span>
        ))}
      </span>
    )
  }
  if (type === "quiz") {
    return answers.map((answer) => (
      <span
        key={answer.text}
        className="rounded-md border border-(--offer-accent) px-3 py-1.5 font-medium text-xs"
      >
        {answer.text}
      </span>
    ))
  }
  return (
    <>
      {type === "age" ? <b className="text-4xl text-(--offer-accent)">{minAge}+</b> : null}
      {type === "scratch" ? (
        <span className="relative grid h-14 place-items-center overflow-hidden rounded-md border-2 border-(--offer-accent) border-dashed bg-background font-bold text-lg">
          {(config.bp / 10_000).toLocaleString(getLocale(), { style: "percent" })}
          <span className="absolute inset-y-0 -start-2 w-2/5 -skew-x-12 bg-(--offer-accent)" />
          <span className="absolute inset-y-0 -end-2 w-1/4 -skew-x-12 bg-(--offer-accent)" />
        </span>
      ) : null}
      {asksEmail(type) ? (
        <span className="rounded-md border bg-background px-3 py-1.5 text-start text-muted-foreground text-xs">
          {m.pic_email()}
        </span>
      ) : null}
      {buttonLabel ? (
        <ShopButton background={accent} color={accentText}>
          {buttonLabel}
        </ShopButton>
      ) : null}
      {declineLabel ? <span className="text-xs underline opacity-80">{declineLabel}</span> : null}
    </>
  )
}

function Wheel({ prizes }: { prizes: PopupConfig["prizes"] }) {
  const angle = 360 / Math.max(1, prizes.length)
  return (
    <svg viewBox="0 -8 200 208" aria-hidden="true" className="w-2/5 shrink-0 drop-shadow-md">
      <circle cx="100" cy="100" r="100" className="fill-(--offer-accent)" />
      {prizes.map(({ label }, index) => {
        const slice = { fill: sliceColor(index) }
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a drawing, its slices never move
          <g key={index}>
            <path d={slicePath(index, prizes.length)} style={slice} stroke="white" />
            <text
              x="184"
              y="100"
              textAnchor="end"
              dominantBaseline="central"
              transform={`rotate(${(index + 0.5) * angle - 90} 100 100)`}
              fontSize={Math.min(14, 118 / Math.max(1, label.length))}
              fill="white"
              className="font-bold"
            >
              {label}
            </text>
          </g>
        )
      })}
      <circle cx="100" cy="100" r="14" fill="white" />
      <path d="M100 18 88 -8h24z" className="fill-foreground stroke-background" />
    </svg>
  )
}
