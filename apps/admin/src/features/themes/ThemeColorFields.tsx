import { colorKey, defaultColor, type ThemeColor } from "@openmers/contract/themeSettings"
import { ColorInput, Hint, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { colorFieldErrors, MAIN_COLORS } from "./themeForm"

const LABELS: Record<ThemeColor, string> = {
  primary: m.primary_color(),
  primaryForeground: m.text_on_primary(),
  background: m.background_color(),
  foreground: m.foreground_color(),
  accent: m.accent_color(),
  accentForeground: m.text_on_accent(),
  secondary: m.secondary_color(),
  secondaryForeground: m.text_on_secondary(),
  muted: m.muted_color(),
  mutedForeground: m.quiet_text_color(),
  card: m.card_color(),
  cardForeground: m.text_on_cards(),
  popover: m.menu_color(),
  popoverForeground: m.text_in_menus(),
  border: m.line_color(),
  input: m.field_edge_color(),
  ring: m.focus_ring_color(),
  destructive: m.error_color(),
}

type Props = {
  settings: Record<string, unknown>
  colors?: readonly ThemeColor[]
  /** The colors of a dark page. */
  dark?: boolean
  onChange: (key: string, value: string) => void
}

/** Colors of the theme; without one, the default stands in the field. */
export function ThemeColorFields({ settings, colors = MAIN_COLORS, dark, onChange }: Props) {
  const errors = colorFieldErrors(settings)
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {colors.map((color) => {
        const key = colorKey(color, dark)
        const id = `theme-setting-${key}`
        const error = errors[key]
        const value = settings[key]
        return (
          <div key={key} className="flex flex-col gap-1">
            <Label htmlFor={id}>{LABELS[color]}</Label>
            <ColorInput
              id={id}
              value={typeof value === "string" ? value : ""}
              fallback={defaultColor(color, dark)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onValueChange={(next) => onChange(key, next)}
            />
            {error ? (
              <Hint id={`${id}-error`} variant="error">
                {error}
              </Hint>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}
