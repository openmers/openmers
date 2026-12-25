const NAMES = ["primary", "accent", "background", "foreground"]

/**
 * Colors a planned launch would bring, tried on this page only: `?om_colors=primary-aa0000.accent-ffeeee`.
 * Nothing is stored; `themeVarsStyle` drops what is not a hex color.
 */
export function previewVars(url: URL): Record<string, string> {
  const pairs = (url.searchParams.get("om_colors") ?? "").split(".").map((pair) => pair.split("-"))
  return Object.fromEntries(
    pairs
      .filter(([name = ""]) => NAMES.includes(name))
      .map(([name, value]) => [`--${name}`, `#${value}`]),
  )
}
