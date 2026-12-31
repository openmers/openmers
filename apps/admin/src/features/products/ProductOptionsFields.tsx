import { Button, Hint, IconButton, Input, Label } from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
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
      <Label>{m.options()}</Label>
      {rows.map((row, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are controlled and have no other identity
        <div key={index} className="flex flex-wrap items-end gap-2">
          <div className="flex w-40 flex-col gap-1">
            <Label htmlFor={`option-${index}`}>{m.option_name()}</Label>
            <Input
              id={`option-${index}`}
              value={row.name}
              maxLength={100}
              placeholder={m.size()}
              onChange={(event) => patch(index, { name: event.target.value })}
            />
          </div>
          <div className="flex min-w-48 flex-1 flex-col gap-1">
            <Label htmlFor={`option-values-${index}`}>{m.values_separated_by_commas()}</Label>
            <Input
              id={`option-values-${index}`}
              value={row.values}
              maxLength={2000}
              placeholder={m.small_medium_large()}
              onChange={(event) => patch(index, { values: event.target.value })}
            />
          </div>
          <IconButton
            type="button"
            variant="transparent"
            aria-label={m.remove_option({ name: row.name || index + 1 })}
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
        <Hint>{hint ?? m.for_a_product_sold_in_several_sizes_or()}</Hint>
      )}
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        onClick={() => onChange([...rows, { name: "", values: "" }])}
      >
        <Plus aria-hidden />
        {m.add_option()}
      </Button>
    </div>
  )
}
