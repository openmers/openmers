import { Hint, TitleInput } from "@openmers/ui"
import type { ReactNode } from "react"

/** The name of a record, written in place, with what can be done with the record beside it. */
export function TitleLine({
  id,
  label,
  placeholder,
  value,
  maxLength,
  error,
  actions,
  onChange,
}: {
  id: string
  /** Said to those who cannot see the field. */
  label: string
  placeholder: string
  value: string
  maxLength?: number
  error?: string
  actions?: ReactNode
  onChange: (value: string) => void
}) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="min-w-60 flex-1">
          <TitleInput
            id={id}
            aria-label={label}
            placeholder={placeholder}
            value={value}
            maxLength={maxLength}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {error ? (
        <Hint id={`${id}-error`} variant="error">
          {error}
        </Hint>
      ) : null}
    </div>
  )
}
