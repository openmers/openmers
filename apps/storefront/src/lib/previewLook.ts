import { type ThemeLook, themeLook } from "@openmers/contract/themeSettings"
import { lookOf, type Themed } from "./themeCss"

const NAMES = ["primary", "accent", "background", "foreground"]

function parsed(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

/**
 * A look tried on this page only; nothing is stored and only allowed values count. `?om_theme=` holds all
 * theme settings as JSON, `?om_colors=primary-aa0000.accent-ffeeee` the colors a planned launch would bring.
 */
export function previewLook(url: URL, info: Themed | null): ThemeLook {
  const look = lookOf(info)
  const whole = url.searchParams.get("om_theme")
  if (whole) return themeLook(parsed(whole))
  const pairs = (url.searchParams.get("om_colors") ?? "").split(".").map((pair) => pair.split("-"))
  const colors = Object.fromEntries(
    pairs
      .filter(([name = ""]) => NAMES.includes(name))
      .map(([name, value]) => [`${name}Color`, `#${value}`]),
  )
  return { ...look, vars: { ...look.vars, ...themeLook(colors).vars } }
}
