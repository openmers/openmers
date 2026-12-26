import type { AppValue } from "../tree"
import { isCall } from "../tree"

/** Where a view stands: what its links, ids and images may lead to. */
export type Place = {
  /** Goes before every id, so that an app cannot take one of the page. */
  app: string
  /** Origins the shop's own images come from, beside the page's. */
  images: readonly string[]
}

const TAGS = new Set(
  (
    "a abbr address article aside b blockquote br button caption cite code col colgroup data dd del details dfn div dl " +
    "dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i img input ins kbd label legend li main " +
    "mark meter nav ol optgroup option output p picture pre progress q s samp section select small span strong sub " +
    "summary sup table tbody td textarea tfoot th thead time tr u ul var " +
    "svg g path circle ellipse line polyline polygon rect text tspan title defs linearGradient radialGradient stop clipPath mask"
  ).split(" "),
)
export const isTag = (type: string) => TAGS.has(type)

const NAMES = new Set(
  // of elements
  (
    "className style title lang dir role tabIndex hidden name value defaultValue checked defaultChecked type placeholder " +
    "disabled readOnly required multiple min max step minLength maxLength pattern rows cols size inputMode autoComplete " +
    "enterKeyHint alt width height loading colSpan rowSpan scope span label selected open dateTime start reversed wrap " +
    "high low optimum noValidate cite " +
    // of drawings
    "viewBox d cx cy r rx ry x y x1 y1 x2 y2 dx dy points fill fillOpacity fillRule clipRule clipPath mask stroke " +
    "strokeWidth strokeLinecap strokeLinejoin strokeDasharray strokeDashoffset strokeOpacity opacity transform offset " +
    "stopColor stopOpacity gradientUnits gradientTransform textAnchor dominantBaseline fontSize fontWeight " +
    "preserveAspectRatio xmlns shapeRendering absoluteStrokeWidth color " +
    // of the parts of the kit
    "variant asChild orientation decorative pressed defaultPressed collapsible defaultOpen position side align sideOffset " +
    "alignOffset textValue activationMode inverted minStepsBetweenThumbs errors spacing direction forceMount rovingFocus loop"
  ).split(" "),
)
const IDS = new Set([
  "id",
  "htmlFor",
  "aria-labelledby",
  "aria-describedby",
  "aria-controls",
  "aria-errormessage",
])
const DATA = /^data-(slot|icon|variant|size|invalid|disabled|orientation|state|active|testid)$/
/** Loads something from an address, or hides that it does. */
const LOADS = /url\s*\(\s*(?!["']?#)|image-set|cross-fade|src\s*\(|\\|@import/i

const sitePath = (value: AppValue): boolean =>
  typeof value === "string" && /^\/(?![/\\])/.test(value)

function link(value: AppValue, app: string): string | undefined {
  if (typeof value !== "string") return undefined
  if (sitePath(value) || /^(mailto|tel):/i.test(value)) return value
  return /^#[\w-]+$/.test(value) ? `#${app}-${value.slice(1)}` : undefined
}

function image(value: AppValue, images: readonly string[]): string | undefined {
  if (typeof value !== "string") return undefined
  if (sitePath(value)) return value
  if (/^data:image\/[\w.+-]+[;,]/i.test(value)) return value
  return images.some((origin) => value.startsWith(`${origin}/`)) ? value : undefined
}

const style = (value: AppValue) =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).filter(([, part]) => !LOADS.test(String(part))))
    : undefined

/** The props of an element that may reach the page; functions become calls to the app. */
export function safeProps(
  props: Record<string, AppValue>,
  { app, images }: Place,
  call: (name: string, args: unknown[]) => unknown,
): Record<string, unknown> {
  const kept: Record<string, unknown> = {}
  for (const [name, value] of Object.entries(props)) {
    if (isCall(value)) {
      if (/^on[A-Z]\w*$/.test(name)) {
        kept[name] = (...args: unknown[]) => {
          call(value.$call, args)
        }
      }
    } else if (name === "href") kept.href = link(value, app)
    else if (name === "src") kept.src = image(value, images)
    else if (name === "style") kept.style = style(value)
    else if (IDS.has(name)) {
      if (typeof value === "string")
        kept[name] = value
          .trim()
          .split(/\s+/)
          .map((id) => `${app}-${id}`)
          .join(" ")
    } else if (NAMES.has(name) || DATA.test(name) || /^aria-[a-z]+$/.test(name)) {
      if (
        typeof value !== "string" ||
        !LOADS.test(value) ||
        name === "value" ||
        name === "defaultValue"
      )
        kept[name] = value
    }
  }
  // nobody types a password into an app
  if (typeof kept.type === "string" && /^(password|file|hidden|image)$/i.test(kept.type))
    kept.type = "text"
  return kept
}
