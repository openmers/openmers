import {
  type CHECKOUT_COLORS,
  CHECKOUT_LOGO_POSITIONS,
  THEME_APPEARANCES,
  THEME_FONTS,
  THEME_IMAGE_FITS,
  THEME_IMAGE_SHAPES,
  THEME_SHADOWS,
  type ThemeColor,
  type ThemeNumber,
} from "@openmers/contract/themeSettings"
import { m } from "../../paraglide/messages.js"

const FONT_LABELS: Record<(typeof THEME_FONTS)[number], string> = {
  inter: "Inter",
  system: m.font_system(),
  humanist: m.font_humanist(),
  geometric: m.font_geometric(),
  rounded: m.font_rounded(),
  serif: m.font_serif(),
  oldStyle: m.font_old_style(),
  didone: m.font_didone(),
  slab: m.font_slab(),
  mono: m.font_mono(),
}
const APPEARANCE_LABELS: Record<(typeof THEME_APPEARANCES)[number], string> = {
  light: m.appearance_light(),
  dark: m.appearance_dark(),
  auto: m.appearance_auto(),
}
const SHADOW_LABELS: Record<(typeof THEME_SHADOWS)[number], string> = {
  none: m.shadow_none(),
  soft: m.shadow_soft(),
  strong: m.shadow_strong(),
}
const SHAPE_LABELS: Record<(typeof THEME_IMAGE_SHAPES)[number], string> = {
  square: m.image_square(),
  portrait: m.image_portrait(),
  tall: m.image_tall(),
  landscape: m.image_landscape(),
  original: m.image_original(),
}
const FIT_LABELS: Record<(typeof THEME_IMAGE_FITS)[number], string> = {
  cover: m.image_fit_cover(),
  contain: m.image_fit_contain(),
}

const POSITION_LABELS: Record<(typeof CHECKOUT_LOGO_POSITIONS)[number], string> = {
  start: m.at_the_start(),
  center: m.in_the_middle(),
  end: m.at_the_end(),
}

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }))
const fonts = options(THEME_FONTS, FONT_LABELS)

type Base = { key: string; label: string; hint?: string }
export type ThemeField =
  | (Base & {
      kind: "choice"
      usual: string
      options: { value: string; label: string }[]
    })
  | (Base & { kind: "number"; key: ThemeNumber; unit?: string })
  /** `like`: the color of the shop it has without one of its own. */
  | (Base & { kind: "color"; key: keyof typeof CHECKOUT_COLORS; like: ThemeColor })

export const APPEARANCE: ThemeField = {
  kind: "choice",
  key: "appearance",
  label: m.appearance(),
  usual: "light",
  options: options(THEME_APPEARANCES, APPEARANCE_LABELS),
}

const text: ThemeField[] = [
  {
    kind: "choice",
    key: "font",
    label: m.font_of_the_text(),
    usual: "system",
    options: fonts,
    hint: m.font_hint(),
  },
  {
    kind: "choice",
    key: "headingFont",
    label: m.font_of_the_headings(),
    usual: "",
    options: [{ value: "", label: m.same_as_the_text() }, ...fonts],
  },
  { kind: "number", key: "fontSize", label: m.text_size(), unit: "px" },
  {
    kind: "number",
    key: "letterSpacing",
    label: m.letter_spacing(),
    unit: "%",
    hint: m.letter_spacing_hint(),
  },
]
const shape: ThemeField[] = [
  { kind: "number", key: "radius", label: m.roundness(), unit: "px", hint: m.roundness_hint() },
  {
    kind: "choice",
    key: "shadow",
    label: m.shadows(),
    usual: "soft",
    options: options(THEME_SHADOWS, SHADOW_LABELS),
  },
  { kind: "number", key: "spacing", label: m.spacing(), unit: "%", hint: m.spacing_hint() },
]
const layout: ThemeField[] = [
  { kind: "number", key: "pageWidth", label: m.page_width(), unit: "px" },
  {
    kind: "number",
    key: "productColumns",
    label: m.products_per_row(),
    hint: m.products_per_row_hint(),
  },
  {
    kind: "choice",
    key: "imageShape",
    label: m.shape_of_product_pictures(),
    usual: "square",
    options: options(THEME_IMAGE_SHAPES, SHAPE_LABELS),
  },
  {
    kind: "choice",
    key: "imageFit",
    label: m.picture_in_its_frame(),
    usual: "cover",
    options: options(THEME_IMAGE_FITS, FIT_LABELS),
  },
]

const checkout: ThemeField[] = [
  {
    kind: "choice",
    key: "checkoutLogoPosition",
    label: m.place_of_the_logo(),
    usual: "start",
    options: options(CHECKOUT_LOGO_POSITIONS, POSITION_LABELS),
    hint: m.checkout_logo_hint(),
  },
  { kind: "number", key: "checkoutLogoHeight", label: m.height_of_the_logo(), unit: "px" },
  {
    kind: "color",
    key: "checkoutBackgroundColor",
    label: m.background_color(),
    like: "background",
  },
  {
    kind: "color",
    key: "checkoutSummaryColor",
    label: m.color_of_the_order_summary(),
    like: "muted",
  },
  { kind: "color", key: "checkoutButtonColor", label: m.color_of_the_buttons(), like: "primary" },
]

/** Parts of the look, each with a page of its own at `/settings/theme/<part>`. */
export const THEME_SECTIONS = {
  colors: { title: m.colors(), fields: [APPEARANCE] },
  text: { title: m.fonts_and_text(), fields: text },
  shape: { title: m.corners_shadows_and_spacing(), fields: shape },
  layout: { title: m.page_and_products(), fields: layout },
  checkout: { title: m.checkout(), fields: checkout, page: "/checkout" },
}
export type ThemeSection = keyof typeof THEME_SECTIONS

export const isThemeSection = (value: string): value is ThemeSection =>
  Object.hasOwn(THEME_SECTIONS, value)
