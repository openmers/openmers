import { Button } from "@openmers/ui"
import { Send } from "@openmers/ui/icons"

export type Look = { text: string; style: "filled" | "outline" | "plain"; color: string | null }

/** Black or white, whichever is easier to read on the color. */
function textOn(color: string): string {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) =>
    Number.parseInt(color.slice(at, at + 2), 16),
  )
  return red * 0.299 + green * 0.587 + blue * 0.114 > 140 ? "black" : "white"
}

const VARIANTS = { filled: "primary", outline: "secondary", plain: "transparent" } as const

/** The button as the shop wants it, on the cart page and in its preview. */
export function ShareButton({
  look: { text, style, color },
  label,
  busy,
  onClick,
}: {
  look: Look
  label: string
  busy?: boolean
  onClick?: () => void
}) {
  const own =
    color === null
      ? undefined
      : style === "filled"
        ? { backgroundColor: color, color: textOn(color) }
        : { color, ...(style === "outline" ? { borderColor: color } : {}) }
  return (
    <Button
      variant={VARIANTS[style]}
      className="w-full"
      style={own}
      isLoading={busy}
      onClick={onClick}
    >
      <Send />
      {text || label}
    </Button>
  )
}
