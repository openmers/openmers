import type { ComponentProps } from "react"
import { m } from "../../paraglide/messages.js"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../ui/input-group"

type Props = Omit<ComponentProps<"input">, "size" | "value" | "onChange" | "type"> & {
  /** A hex color such as #1a73e8, or what is typed on the way to one. "" = none. */
  value: string
  /** The color that holds without one; shown in the swatch and as the placeholder. */
  fallback?: string
  onValueChange: (value: string) => void
}

const long = (hex: string | undefined) => {
  if (!hex || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return undefined
  return hex.length === 4 ? hex.replace(/[0-9a-f]/gi, "$&$&") : hex
}

/** A color, picked from the swatch or typed as a hex value. */
export function ColorInput({ value, fallback, onValueChange, className, ...rest }: Props) {
  return (
    <InputGroup className={className}>
      <InputGroupAddon role="presentation">
        <input
          type="color"
          aria-label={m.pick_a_color()}
          className="size-5 shrink-0 cursor-pointer appearance-none overflow-hidden rounded-full border border-border bg-transparent p-0 disabled:cursor-default [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0 [&::-webkit-color-swatch]:border-0"
          value={long(value.trim()) ?? long(fallback) ?? "#000000"}
          disabled={rest.disabled || rest.readOnly}
          onChange={(event) => onValueChange(event.target.value)}
        />
      </InputGroupAddon>
      <InputGroupInput
        spellCheck={false}
        autoComplete="off"
        maxLength={7}
        placeholder={fallback}
        {...rest}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
      />
    </InputGroup>
  )
}
