import { z } from "zod"

// Everything a shop can set about its look, and how it becomes the shadcn/ui variables of the theme.
// The admin's fields, the agent's tool, the shop and its preview all read this one list.

/** Name → what the theme shows by default, on a light and on a dark page (`packages/shop-ui/src/theme.css`). */
const COLORS = {
  primary: ["#171717", "#e5e5e5", "Buttons and other main parts"],
  primaryForeground: ["#fafafa", "#171717", "Text on the primary color"],
  background: ["#ffffff", "#0a0a0a", "Behind everything"],
  foreground: ["#0a0a0a", "#fafafa", "Text"],
  accent: ["#f5f5f5", "#262626", "What the pointer is on, and highlights"],
  accentForeground: ["#171717", "#fafafa", "Text on the accent color"],
  secondary: ["#f5f5f5", "#262626", "Second buttons and badges"],
  secondaryForeground: ["#171717", "#fafafa", "Text on the secondary color"],
  muted: ["#f5f5f5", "#262626", "Quiet areas, such as behind pictures"],
  mutedForeground: ["#737373", "#a1a1a1", "Quiet text, such as prices and hints"],
  card: ["#ffffff", "#171717", "Cards"],
  cardForeground: ["#0a0a0a", "#fafafa", "Text on cards"],
  popover: ["#ffffff", "#171717", "Menus that open"],
  popoverForeground: ["#0a0a0a", "#fafafa", "Text in menus that open"],
  border: ["#e5e5e5", "#222222", "Lines"],
  input: ["#e5e5e5", "#2e2e2e", "Edge of fields"],
  ring: ["#a1a1a1", "#737373", "Ring around what the keyboard is on"],
  destructive: ["#e7000b", "#ff6467", "Errors and deleting"],
} as const

/** Colors of the checkout alone; without one it has those of the shop. */
export const CHECKOUT_COLORS = {
  checkoutBackgroundColor: ["--checkout-background", "Behind the steps of the checkout"],
  checkoutSummaryColor: ["--checkout-summary", "Behind the order summary of the checkout"],
  checkoutButtonColor: ["--checkout-button", "Buttons, step numbers and ticks of the checkout"],
} as const
export const CHECKOUT_LOGO_POSITIONS = ["start", "center", "end"] as const

export type ThemeColor = keyof typeof COLORS
export const THEME_COLORS = Object.keys(COLORS) as ThemeColor[]

/** The setting of a color: `primaryColor`, or `darkPrimaryColor` for a dark page. */
export const colorKey = (color: ThemeColor, dark = false) =>
  dark ? `dark${color[0]?.toUpperCase()}${color.slice(1)}Color` : `${color}Color`

export const defaultColor = (color: ThemeColor, dark = false): string => COLORS[color][dark ? 1 : 0]

/** Font families that every device has some of; only Inter is sent along. Nothing is asked of other sites. */
const FONTS = {
  system:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu, Cantarell, "Open Sans", "Helvetica Neue"',
  inter: "InterVariable, Inter",
  humanist: 'Seravek, "Gill Sans Nova", Ubuntu, Calibri, "DejaVu Sans"',
  geometric: 'Avenir, Montserrat, Corbel, "URW Gothic"',
  rounded: 'ui-rounded, "Hiragino Maru Gothic ProN", Quicksand, Comfortaa, "Arial Rounded MT Bold"',
  serif: 'Charter, "Bitstream Charter", "Sitka Text", Cambria',
  oldStyle: '"Iowan Old Style", "Palatino Linotype", "URW Palladio L", P052',
  didone: 'Didot, "Bodoni MT", "Noto Serif Display", "URW Palladio L", P052, Sylfaen',
  slab: 'Rockwell, "Rockwell Nova", "Roboto Slab", "DejaVu Serif", "Sitka Small"',
  mono: 'ui-monospace, "Cascadia Code", Menlo, Consolas, "DejaVu Sans Mono"',
} as const
const SERIFS: readonly string[] = ["serif", "oldStyle", "didone", "slab"]
export const THEME_FONTS = Object.keys(FONTS) as (keyof typeof FONTS)[]

export const THEME_SHADOWS = ["none", "soft", "strong"] as const
export const THEME_APPEARANCES = ["light", "dark", "auto"] as const
export const THEME_IMAGE_SHAPES = ["square", "portrait", "tall", "landscape", "original"] as const
export const THEME_IMAGE_FITS = ["cover", "contain"] as const

const SHADOW = { none: "0", soft: "1", strong: "3" }
const SHAPE = {
  square: "1 / 1",
  portrait: "4 / 5",
  tall: "2 / 3",
  landscape: "4 / 3",
  original: "auto",
}

/** Whole numbers: lowest, highest, default, and what they mean. */
export const THEME_NUMBERS = {
  radius: [0, 32, 10, "Roundness of buttons, fields, cards and pictures, in pixels"],
  fontSize: [13, 20, 16, "Size of plain text in pixels; everything else grows along"],
  letterSpacing: [-5, 20, 0, "Space between letters, in hundredths of the text size"],
  spacing: [75, 150, 100, "Space around and between things, in percent"],
  pageWidth: [800, 2400, 1152, "Widest the page gets, in pixels"],
  productColumns: [2, 6, 4, "Products side by side on a wide screen"],
  checkoutLogoHeight: [16, 160, 40, "Height of the logo at the top of the checkout, in pixels"],
} as const satisfies Record<string, readonly [number, number, number, string]>
export type ThemeNumber = keyof typeof THEME_NUMBERS

const hex = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "a hex color such as #1a73e8")
const number = (key: ThemeNumber) => {
  const [min, max, usual, text] = THEME_NUMBERS[key]
  return z.number().int().min(min).max(max).describe(`${text}. Default ${usual}.`)
}
const colorShape = (dark: boolean) =>
  Object.fromEntries(
    THEME_COLORS.map((color) => [
      colorKey(color, dark),
      hex.describe(`${COLORS[color][2]}${dark ? ", on a dark page" : ""}.`),
    ]),
  )

const shape: Record<string, z.ZodType> = {
  appearance: z
    .enum(THEME_APPEARANCES)
    .describe("light (default), dark, or auto = what the visitor's device is set to."),
  ...colorShape(false),
  ...colorShape(true),
  font: z
    .enum(THEME_FONTS)
    .describe("Font of the text. Default system. All but inter use what the visitor's device has."),
  headingFont: z.enum(THEME_FONTS).describe("Font of the headings; without it, that of the text."),
  fontSize: number("fontSize"),
  letterSpacing: number("letterSpacing"),
  radius: number("radius"),
  shadow: z.enum(THEME_SHADOWS).describe("Shadows of fields, buttons and cards. Default soft."),
  spacing: number("spacing"),
  pageWidth: number("pageWidth"),
  productColumns: number("productColumns"),
  imageShape: z.enum(THEME_IMAGE_SHAPES).describe("Shape of product pictures. Default square."),
  imageFit: z
    .enum(THEME_IMAGE_FITS)
    .describe("cover (default) = cut to the shape; contain = the whole picture is shown."),
  checkoutLogoPosition: z
    .enum(CHECKOUT_LOGO_POSITIONS)
    .describe("Where the logo stands at the top of the checkout. Default start."),
  checkoutLogoHeight: number("checkoutLogoHeight"),
  ...Object.fromEntries(
    Object.entries(CHECKOUT_COLORS).map(([key, [, text]]) => [
      key,
      hex.describe(`${text}. Its text color follows by itself.`),
    ]),
  ),
}
export const THEME_SETTING_KEYS = Object.keys(shape)

/** Settings to change; `null` brings the default back, one that is left out stays. */
export const themeChangesSchema = z
  .strictObject(
    Object.fromEntries(
      Object.entries(shape).map(([key, type]) => [key, type.nullable().optional()]),
    ),
  )
  .refine((changes) => Object.keys(changes).length > 0, { message: "give at least one setting" })

type Vars = Record<string, string>
export type ThemeLook = {
  appearance: (typeof THEME_APPEARANCES)[number]
  /** On every page; with the colors of a light one. */
  vars: Vars
  /** Colors on a dark page. */
  darkVars: Vars
}

const variable = (color: string) =>
  `--${color.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`

/** Black or white, whichever can be read better on `color`. */
export function readableOn(color: string): string {
  const digits = color.length === 4 ? color.replace(/[0-9a-f]/gi, "$&$&") : color
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(digits.slice(at, at + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#0a0a0a" : "#fafafa"
}

function colorVars(settings: Record<string, unknown>, dark: boolean): Vars {
  const vars: Vars = {}
  for (const color of THEME_COLORS) {
    const value = hex.safeParse(settings[colorKey(color, dark)])
    if (value.success) vars[variable(color)] = value.data
  }
  // A color without a text color of its own gets one that can be read on it.
  for (const color of ["primary", "accent", "secondary", "card", "popover"]) {
    const text = `${variable(color)}-foreground`
    const own = vars[variable(color)]
    if (own && !vars[text]) vars[text] = readableOn(own)
  }
  if (vars["--background"] && !vars["--foreground"]) {
    vars["--foreground"] = readableOn(vars["--background"])
  }
  return vars
}

/** Stored settings → CSS variables. What is unknown or not allowed is dropped, so nothing else gets into the page. */
export function themeLook(stored: unknown): ThemeLook {
  const settings: Record<string, unknown> =
    stored !== null && typeof stored === "object" && !Array.isArray(stored) ? { ...stored } : {}
  const valid = (key: string) => {
    const parsed = shape[key]?.safeParse(settings[key])
    return parsed?.success ? parsed.data : undefined
  }
  const vars = colorVars(settings, false)
  const set = (name: string, key: string, css: (value: never) => string) => {
    const value = valid(key)
    if (value !== undefined) vars[name] = css(value as never)
  }
  const family = (font: keyof typeof FONTS) => {
    // the theme's own font, to the letter as in theme.css
    if (font === "system") return `${FONTS.system}, sans-serif`
    return `${FONTS[font]}, "Noto Sans Arabic Variable", ${font === "mono" ? "monospace" : SERIFS.includes(font) ? "serif" : "sans-serif"}`
  }
  set("--font-body", "font", family)
  set("--font-heading", "headingFont", family)
  set("--text-root", "fontSize", (px: number) => `${px / 16}`)
  set("--tracking-body", "letterSpacing", (value: number) => `${value / 100}em`)
  set("--radius", "radius", (px: number) => `${px}px`)
  set("--shadow-strength", "shadow", (value: keyof typeof SHADOW) => SHADOW[value])
  set("--spacing", "spacing", (percent: number) => `${percent / 400}rem`)
  set("--page-width", "pageWidth", (px: number) => `${px}px`)
  set("--product-columns", "productColumns", String)
  set("--product-columns-tablet", "productColumns", (count: number) => `${Math.min(count, 3)}`)
  set("--product-image", "imageShape", (value: keyof typeof SHAPE) => SHAPE[value])
  set("--product-image-fit", "imageFit", String)
  set("--checkout-logo-height", "checkoutLogoHeight", (px: number) => `${px}px`)
  const logo = valid("checkoutLogoPosition")
  if (logo !== undefined) {
    vars["--checkout-logo-before"] = logo === "start" ? "0px" : "auto"
    vars["--checkout-logo-after"] = logo === "end" ? "0px" : "auto"
  }
  for (const [key, [name]] of Object.entries(CHECKOUT_COLORS)) {
    const value = valid(key)
    if (typeof value !== "string") continue
    vars[name] = value
    vars[`${name}-foreground`] = readableOn(value)
  }
  return {
    appearance: (valid("appearance") as ThemeLook["appearance"] | undefined) ?? "light",
    vars,
    darkVars: colorVars(settings, true),
  }
}
