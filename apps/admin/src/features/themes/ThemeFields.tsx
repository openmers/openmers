import { colorKey, defaultColor, THEME_NUMBERS } from "@openmers/contract/themeSettings"
import { ColorInput, Hint, Label, NumberInput } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { m } from "../../paraglide/messages.js"
import type { ThemeField } from "./themeSections"

type Settings = Record<string, unknown>
/** A select cannot hold an empty value. */
const NONE = "none-chosen"

/** Fields of the theme that are no colors; what is not set shows its default. */
export function ThemeFields({
  fields,
  settings,
  invalid,
  canWrite,
  onChange,
}: {
  fields: ThemeField[]
  settings: Settings
  /** Keys whose value the shop would refuse. */
  invalid: readonly string[]
  canWrite: boolean
  onChange: (key: string, value: unknown) => void
}) {
  return fields.map((field) => {
    const id = `theme-setting-${field.key}`
    if (field.kind === "choice") {
      const value = String(settings[field.key] ?? field.usual)
      return (
        <div key={field.key} className="flex flex-col gap-1">
          <ChoiceField
            id={id}
            label={field.label}
            value={value || NONE}
            options={field.options.map((one) => ({ ...one, value: one.value || NONE }))}
            disabled={!canWrite}
            onChange={(next) => {
              const chosen = next === NONE ? "" : next
              onChange(field.key, chosen === field.usual ? undefined : chosen)
            }}
          />
          {field.hint ? <Hint>{field.hint}</Hint> : null}
        </div>
      )
    }
    if (field.kind === "color") {
      const value = settings[field.key]
      const bad = invalid.includes(field.key)
      return (
        <div key={field.key} className="flex flex-col gap-1 sm:w-72">
          <Label htmlFor={id}>{field.label}</Label>
          <ColorInput
            id={id}
            value={typeof value === "string" ? value : ""}
            fallback={String(settings[colorKey(field.like)] ?? defaultColor(field.like))}
            disabled={!canWrite}
            aria-invalid={bad || undefined}
            aria-describedby={bad ? `${id}-error` : undefined}
            onValueChange={(next) => onChange(field.key, next)}
          />
          {bad ? (
            <Hint id={`${id}-error`} variant="error">
              {m.use_a_hex_color_such_as_rgb_or()}
            </Hint>
          ) : null}
        </div>
      )
    }
    const [min, max, usual] = THEME_NUMBERS[field.key]
    const bad = invalid.includes(field.key)
    return (
      <div key={field.key} className="flex flex-col gap-1">
        <Label htmlFor={id}>{field.label}</Label>
        <NumberInput
          id={id}
          type="number"
          className="sm:w-72"
          min={min}
          max={max}
          suffix={field.unit}
          placeholder={String(usual)}
          value={String(settings[field.key] ?? "")}
          aria-invalid={bad || undefined}
          aria-describedby={`${id}-hint`}
          onChange={({ target }) =>
            onChange(field.key, target.value === "" ? undefined : Number(target.value))
          }
        />
        <Hint id={`${id}-hint`} variant={bad ? "error" : undefined}>
          {[field.hint, m.between_and_default({ min, max, usual })].filter(Boolean).join(" ")}
        </Hint>
      </div>
    )
  })
}
