import { Minus, Plus } from "lucide-react"
import type { ComponentProps, ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../../ui/input-group"
import { cn } from "../../utils/cn"
import { atLimit, nudge } from "./nudge"

type Props = Omit<ComponentProps<"input">, "size" | "prefix"> & {
  size?: "base" | "small"
  /** A currency or unit inside the field. */
  prefix?: ReactNode
  suffix?: ReactNode
  inputClassName?: string
  /** Leaves out the minus and plus buttons where there is no room, as in a table. The arrow keys stay. */
  plain?: boolean
}

const limit = (value: string | number | undefined) =>
  value === undefined || value === "" ? undefined : Number(value)

/** Types for the person: forms hear it like any other input. */
function type(input: HTMLInputElement, text: string) {
  if (input.disabled || input.readOnly || text === input.value) return
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, text)
  input.dispatchEvent(new Event("input", { bubbles: true }))
}

/**
 * Number field with minus and plus buttons; the arrow keys do the same, ten at a time with Shift.
 * `Input` turns into it for `type="number"` and for a numeric `inputMode`. As a text field it stops at 0
 * unless `min` says otherwise, and keeps a decimal comma.
 */
export function NumberInput({
  className,
  inputClassName,
  size = "base",
  prefix,
  suffix,
  plain = false,
  onKeyDown,
  ...rest
}: Props) {
  const min = limit(rest.min) ?? (rest.type === "number" ? undefined : 0)
  // Money and rates with a fine step still move by whole units: 24.99 to 25.99.
  const step = Math.max(1, Number(rest.step) || 1)
  const limits = { min, max: limit(rest.max), step }
  const button = (direction: 1 | -1) => (
    <InputGroupButton
      size="icon-xs"
      variant="secondary"
      tabIndex={-1}
      aria-label={direction === 1 ? m.increase() : m.decrease()}
      disabled={rest.disabled || rest.readOnly || atLimit(rest.value, direction, limits)}
      onClick={(event) => {
        const input = event.currentTarget
          .closest("[data-slot=input-group]")
          ?.querySelector<HTMLInputElement>("input")
        if (input) type(input, nudge(input.value, direction, limits))
      }}
    >
      {direction === 1 ? <Plus aria-hidden /> : <Minus aria-hidden />}
    </InputGroupButton>
  )
  return (
    <InputGroup
      className={cn(
        "min-w-28 has-[input:user-invalid]:shadow-(--elevation-input-error)",
        size === "small" && "h-7",
        className,
      )}
    >
      {prefix ? (
        <InputGroupAddon role="presentation" className="uppercase">
          {prefix}
        </InputGroupAddon>
      ) : null}
      <InputGroupInput
        {...rest}
        className={cn(
          "[appearance:textfield] tabular-nums [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          inputClassName,
        )}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (event.defaultPrevented) return
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return
          event.preventDefault()
          const steps = (event.key === "ArrowUp" ? 1 : -1) * (event.shiftKey ? 10 : 1)
          type(event.currentTarget, nudge(event.currentTarget.value, steps, limits))
        }}
      />
      {plain && !suffix ? null : (
        <InputGroupAddon
          role="presentation"
          align="inline-end"
          className="gap-1 has-[>button]:pe-1"
        >
          {suffix ? <span className="pe-1">{suffix}</span> : null}
          {plain ? null : button(-1)}
          {plain ? null : button(1)}
        </InputGroupAddon>
      )}
    </InputGroup>
  )
}
