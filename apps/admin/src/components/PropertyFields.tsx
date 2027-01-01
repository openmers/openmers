import {
  Hint,
  Input,
  PropertyRow,
  QuickField,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@openmers/ui"
import { formatDate } from "../lib/format"
import { m } from "../paraglide/messages.js"

const DOTS = {
  green: "bg-success-icon",
  grey: "bg-muted-foreground",
  orange: "bg-warning-icon",
} as const

/** The state of a record with a colored dot, as the first line of its side column. */
export function StatusProperty<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string; color: keyof typeof DOTS }[]
  onChange: (value: T) => void
}) {
  return (
    <PropertyRow label={m.status()} htmlFor="status">
      <Select value={value} onValueChange={(next) => onChange(next as T)}>
        <QuietSelectTrigger id="status">
          <SelectValue />
        </QuietSelectTrigger>
        <SelectContent align="end">
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              <span aria-hidden className={`size-2 shrink-0 rounded-full ${DOTS[option.color]}`} />
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </PropertyRow>
  )
}

/** A short text of a record; what other records use is offered below the field. */
export function TextProperty({
  id,
  label,
  value,
  offers = [],
  hint,
  placeholder,
  maxLength = 200,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  offers?: string[]
  hint?: string
  placeholder?: string
  maxLength?: number
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const typed = value.trim().toLocaleLowerCase()
  const shown = offers
    .filter((offer) => offer !== value && offer.toLocaleLowerCase().includes(typed))
    .slice(0, 6)
  return (
    <QuickField look="row" label={label} value={value} empty={m.not_set()} disabled={disabled}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
      {shown.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {shown.map((offer) => (
            <button
              key={offer}
              type="button"
              className="max-w-full cursor-pointer truncate rounded-(--radius-badge) bg-accent px-2 py-0.5 text-sm outline-ring hover:bg-accent-active focus-visible:outline-2"
              onClick={() => onChange(offer)}
            >
              {offer}
            </button>
          ))}
        </div>
      ) : null}
      {hint ? <Hint>{hint}</Hint> : null}
    </QuickField>
  )
}

/** A moment typed in the person's own time; `value` is `datetime-local` text. */
export function DateProperty({
  id,
  label,
  value,
  hint,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  hint?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const time = new Date(value).getTime()
  return (
    <QuickField
      look="row"
      label={label}
      value={Number.isNaN(time) ? "" : formatDate(time)}
      empty={m.not_set()}
      disabled={disabled}
    >
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <Input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <Hint>{hint}</Hint> : null}
    </QuickField>
  )
}
