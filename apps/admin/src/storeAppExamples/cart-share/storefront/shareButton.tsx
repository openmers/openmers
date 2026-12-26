import { Button, Spinner } from "@openmers/shop-ui"
import { Send } from "@openmers/shop-ui/icons"
import { colorsOf, type Look } from "../lib/look"

const VARIANTS = { filled: "default", outline: "outline", plain: "ghost" } as const

/** The button as the shop wants it; without a color of its own it follows the theme. */
export function ShareButton({
  look,
  label,
  busy,
  onClick,
}: {
  look: Look
  label: string
  busy: boolean
  onClick: () => void
}) {
  return (
    <Button
      variant={VARIANTS[look.style]}
      className="w-full"
      style={colorsOf(look)}
      disabled={busy}
      onClick={onClick}
    >
      {busy ? <Spinner /> : <Send />}
      {look.text || label}
    </Button>
  )
}
