import { ChevronsUpDown, Plus } from "lucide-react"
import { type ComponentProps, type ReactNode, useState } from "react"
import { cn } from "../../utils/cn"
import { Popover, PopoverContent, PopoverTrigger } from "../popover"
import { Select, SelectContent, SelectTrigger, SelectValue } from "../select"
import { Switch } from "../switch"

const chip =
  "inline-flex h-7 max-w-full items-center gap-1.5 rounded-full text-sm whitespace-nowrap text-subtle"

/** The value of a chip, on a lighter ground of its own. */
const chipValue =
  "inline-flex h-5.5 max-w-40 items-center rounded-full bg-background px-2 text-foreground shadow-(--elevation-knob) tabular-nums dark:bg-secondary-active"

type Props = {
  label: string
  /** What is set now, in a few letters; nothing means not set. */
  value?: ReactNode
  /** Said in place of the value when there is none; a `row` shows it, a `chip` is its plus sign. */
  empty?: string
  /** A chip in a row of chips, or a line of a list with the value at its end. */
  look?: "chip" | "row"
  invalid?: boolean
  disabled?: boolean
  /** Fields of the setting; a change counts at once, closing only hides them. */
  children: ReactNode
  contentClassName?: string
}

/** A setting that stays one line until someone wants to change it. */
export function QuickField({
  label,
  value,
  empty,
  look = "chip",
  invalid,
  disabled,
  children,
  contentClassName,
}: Props) {
  const [open, setOpen] = useState(false)
  const filled = value !== undefined && value !== null && value !== ""
  const trigger = (
    <PopoverTrigger asChild>
      <button
        type="button"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        className={cn(
          "outline-none transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:text-destructive",
          look === "chip"
            ? [
                chip,
                "border ps-2.5 aria-invalid:border-destructive",
                filled
                  ? "border-transparent bg-accent pe-0.5 hover:bg-accent-active"
                  : "border-dashed border-border ps-2 pe-2.5 hover:bg-muted",
              ]
            : "flex min-h-7 w-full items-center justify-between gap-3 rounded-(--radius-inner) text-start text-sm",
          look === "row" && "group/quick",
        )}
      >
        {look === "chip" && !filled ? <Plus aria-hidden className="size-4 shrink-0" /> : null}
        <span className={look === "row" ? "shrink-0" : undefined}>{label}</span>
        {look === "row" ? (
          <span className="-me-2 flex min-w-0 items-center gap-1.5 rounded-full py-1 ps-2.5 pe-2 text-subtle transition-colors duration-100 group-enabled/quick:group-hover/quick:bg-accent group-aria-expanded/quick:bg-accent">
            <span className="truncate">{filled ? value : empty}</span>
            <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </span>
        ) : filled ? (
          <span className={chipValue}>
            <span className="truncate">{value}</span>
          </span>
        ) : null}
      </button>
    </PopoverTrigger>
  )
  return (
    <Popover open={open} onOpenChange={setOpen}>
      {trigger}
      <PopoverContent
        align={look === "row" ? "end" : "start"}
        aria-label={label}
        className={cn("flex w-72 flex-col gap-2 overflow-visible p-3", contentClassName)}
        onKeyDown={(event) => {
          // Enter in a plain field means done
          if (event.key !== "Enter" || event.defaultPrevented) return
          if (!(event.target instanceof HTMLInputElement)) return
          event.preventDefault()
          setOpen(false)
        }}
      >
        {children}
      </PopoverContent>
    </Popover>
  )
}

/** A choice among the chips. */
export function SelectChip({
  label,
  value,
  disabled,
  invalid,
  onValueChange,
  children,
}: {
  label: string
  value: string
  disabled?: boolean
  invalid?: boolean
  onValueChange: (value: string) => void
  /** `SelectItem`s. */
  children: ReactNode
}) {
  return (
    <span className={cn(chip, "bg-accent ps-2.5 pe-0.5", invalid && "text-destructive")}>
      {label}
      <Select value={value} disabled={disabled} onValueChange={onValueChange}>
        <SelectTrigger
          aria-label={label}
          aria-invalid={invalid || undefined}
          className={cn(chipValue, "h-5.5! w-auto min-w-0 gap-1 pe-1")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </span>
  )
}

/** An on or off setting, small enough to stand among the chips. */
export function SwitchChip({
  children,
  ...rest
}: Omit<ComponentProps<typeof Switch>, "children"> & { children: ReactNode }) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the switch is inside
    <label className={cn(chip, "bg-accent ps-2.5 pe-1.5 has-disabled:opacity-60")}>
      {children}
      <Switch {...rest} />
    </label>
  )
}
