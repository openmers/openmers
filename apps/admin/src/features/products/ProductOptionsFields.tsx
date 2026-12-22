import { Button, Hint, IconButton, Input, Label } from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import type { OptionValues } from "./productOptionsForm"

/** Editable option rows (size, color) with their values. */
export function ProductOptionsFields({
  rows,
  error,
  hint,
  onChange,
}: {
  rows: OptionValues[]
  error?: string
  hint?: string
  onChange: (rows: OptionValues[]) => void
}) {
  const patch = (index: number, change: Partial<OptionValues>) =>
    onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)))

  return (
    <div className="flex flex-col gap-2">
      <Label>Options</Label>
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are controlled and have no other identity
        <div key={index} className="flex flex-wrap items-end gap-2">
          <div className="flex w-40 flex-col gap-1">
            <Label htmlFor={`option-${index}`}>Option name</Label>
            <Input
              id={`option-${index}`}
              value={row.name}
              maxLength={100}
              placeholder="Size"
              onChange={(event) => patch(index, { name: event.target.value })}
            />
          </div>
          <div className="flex min-w-48 flex-1 flex-col gap-1">
            <Label htmlFor={`option-values-${index}`}>Values, separated by commas</Label>
            <Input
              id={`option-values-${index}`}
              value={row.values}
              maxLength={2000}
              placeholder="Small, Medium, Large"
              onChange={(event) => patch(index, { values: event.target.value })}
            />
          </div>
          <IconButton
            type="button"
            variant="transparent"
            aria-label={`Remove option ${row.name || index + 1}`}
            onClick={() => onChange(rows.filter((_, i) => i !== index))}
          >
            <X />
          </IconButton>
        </div>
      ))}
      {error ? (
        <Hint variant="error" role="alert">
          {error}
        </Hint>
      ) : (
        <Hint>
          {hint ??
            'For a product sold in several sizes or colors. Put a value with a comma in quotes: "1,5 L".'}
        </Hint>
      )}
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        onClick={() => onChange([...rows, { name: "", values: "" }])}
      >
        Add option
      </Button>
    </div>
  )
}
