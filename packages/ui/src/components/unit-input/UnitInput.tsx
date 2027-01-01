import { Fragment } from "react"
import { InputGroup, InputGroupAddon, InputGroupInput } from "../../ui/input-group"
import { cn } from "../../utils/cn"
import { stepByKey } from "../number-input/nudge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../select"

export type UnitPart = {
  id: string
  /** Names the number for screen readers, and for everyone who points at it. */
  label: string
  /** One or two letters before the number, needed when there are several. */
  mark?: string
  value: string
  invalid?: boolean
  onChange: (value: string) => void
}

/** What a number may look like while it is typed; anything else is not taken. */
const NUMBER = /^\d*[.,]?\d*$/

/** One number, or a few that belong together such as the sides of a box, with the unit they are in. */
export function UnitInput({
  parts,
  unit,
  units,
  unitLabel,
  disabled,
  className,
  onUnitChange,
}: {
  parts: UnitPart[]
  unit: string
  units: readonly { value: string; label: string }[]
  /** Names the choice of the unit. */
  unitLabel: string
  disabled?: boolean
  className?: string
  onUnitChange: (unit: string) => void
}) {
  return (
    <InputGroup className={className}>
      {parts.map((part, at) => (
        <Fragment key={part.id}>
          {at > 0 ? (
            <span aria-hidden className="shrink-0 text-muted-foreground text-sm">
              ×
            </span>
          ) : null}
          {part.mark ? (
            <label
              htmlFor={part.id}
              title={part.label}
              className="shrink-0 cursor-text ps-3 text-muted-foreground text-sm"
            >
              {part.mark}
            </label>
          ) : null}
          <InputGroupInput
            id={part.id}
            inputMode="decimal"
            autoComplete="off"
            aria-label={part.label}
            title={part.mark ? part.label : undefined}
            aria-invalid={part.invalid || undefined}
            placeholder="0"
            disabled={disabled}
            className={cn("min-w-0 tabular-nums", part.mark && "ps-1.5 pe-1")}
            value={part.value}
            onKeyDown={(event) => stepByKey(event, { min: 0 })}
            onChange={(event) => {
              if (NUMBER.test(event.target.value)) part.onChange(event.target.value)
            }}
          />
        </Fragment>
      ))}
      <InputGroupAddon role="presentation" align="inline-end" className="gap-1 pe-1!">
        <span aria-hidden className="h-4 w-px bg-border" />
        <Select value={unit} disabled={disabled} onValueChange={onUnitChange}>
          <SelectTrigger
            aria-label={unitLabel}
            className="h-6! w-auto min-w-0 gap-1 rounded-(--radius-inner) bg-transparent px-1.5 text-foreground shadow-none hover:bg-accent data-open:bg-accent data-open:shadow-none dark:bg-transparent"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {units.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </InputGroupAddon>
    </InputGroup>
  )
}
