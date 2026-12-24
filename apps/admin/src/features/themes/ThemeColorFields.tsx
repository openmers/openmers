import { Hint, Input, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import {
  COLOR_SETTING_KEYS,
  type ColorSettingKey,
  colorFieldErrors,
  readColorFields,
} from "./themeForm"

const LABELS: Record<ColorSettingKey, string> = {
  primaryColor: m.primary_color(),
  accentColor: m.accent_color(),
  backgroundColor: m.background_color(),
  foregroundColor: m.foreground_color(),
}

type Props = {
  settings: Record<string, unknown> | null
  onChange: (key: ColorSettingKey, value: string) => void
}

/** Text-only hex color fields; values mirror the settings JSON document. */
export function ThemeColorFields({ settings, onChange }: Props) {
  const fields = settings ? readColorFields(settings) : null
  const errors = settings ? colorFieldErrors(settings) : {}

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {COLOR_SETTING_KEYS.map((key) => {
        const id = `theme-setting-${key}`
        const error = fields ? errors[key] : undefined
        return (
          <div key={key} className="flex flex-col gap-1">
            <Label htmlFor={id}>{LABELS[key]}</Label>
            <Input
              id={id}
              className="font-mono"
              spellCheck={false}
              autoComplete="off"
              placeholder="#RRGGBB"
              value={fields ? fields[key] : ""}
              disabled={fields === null}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(event) => onChange(key, event.target.value)}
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
