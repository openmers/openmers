import { cn, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@openmers/ui"
import { FieldLabel } from "./FieldLabel"

/** Few enough and short enough to stand side by side. */
const fits = (options: readonly { label: string }[]) =>
  options.length <= 3 && options.every(({ label }) => label.length <= 14)

/** With more choices than these none is drawn ahead. */
const MOST_AHEAD = 5

/** One of a few named values: buttons beside each other, or a list when they are long. */
export function ChoiceSetting({
  id,
  label,
  hint,
  value,
  options,
  onChange,
  onExpect,
}: {
  id: string
  label: string
  hint?: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
  /** Told as the pointer or the keyboard gets here, so that the preview is ready for the choice. */
  onExpect: (values: string[]) => void
}) {
  const others = options.flatMap((option) => (option.value === value ? [] : option.value))
  const expect = () => {
    if (others.length <= MOST_AHEAD) onExpect(others)
  }
  if (!fits(options)) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <FieldLabel id={id} label={label} hint={hint} />
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger
            onPointerEnter={expect}
            onFocus={expect}
            id={id}
            aria-label={label}
            className="w-full"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    )
  }
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="mb-1 font-medium text-sm">{label}</legend>
      <div className="flex rounded-(--radius-control) bg-muted p-0.5">
        {options.map((option) => (
          <button
            key={option.value}
            onPointerEnter={expect}
            onFocus={expect}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-7 flex-1 cursor-pointer truncate rounded-(--radius-inner) px-2 text-sm outline-ring focus-visible:outline-2 disabled:cursor-default",
              option.value === value
                ? "bg-background font-medium shadow-(--elevation-knob)"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
