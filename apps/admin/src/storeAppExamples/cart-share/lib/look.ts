/** How the button looks. `color: null` is the shop's own. */
export type Look = { text: string; style: "filled" | "outline" | "plain"; color: string | null }

/** Black or white, whichever is easier to read on the color. */
function textOn(color: string): string {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  )
  return red * 0.299 + green * 0.587 + blue * 0.114 > 140 ? "black" : "white"
}

/** The style of a button in the chosen color; none for the shop's own. */
export function colorsOf({ color, style }: Look) {
  if (color === null) return undefined
  if (style === "filled") return { backgroundColor: color, color: textOn(color) }
  return { color, ...(style === "outline" ? { borderColor: color } : {}) }
}
