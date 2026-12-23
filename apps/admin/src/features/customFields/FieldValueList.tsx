import { Button, IconButton } from "@openmers/ui"
import { X } from "@openmers/ui/icons"
import { FieldValueInput } from "./FieldValueInput"
import type { FieldDefinition } from "./fieldTypes"

/** One input, or one per entry of a list field. */
export function FieldValueList({
  id,
  field,
  value,
  disabled,
  onChange,
}: {
  id: string
  field: FieldDefinition
  value: unknown
  disabled: boolean
  onChange: (value: unknown) => void
}) {
  if (!field.list) {
    return (
      <FieldValueInput
        id={id}
        label={field.name}
        field={field}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
    )
  }
  const items = Array.isArray(value) && value.length > 0 ? value : [null]
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: entries are controlled and have no other identity
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <FieldValueInput
              id={index === 0 ? id : `${id}-${index}`}
              label={`${field.name} ${index + 1}`}
              field={field}
              value={item}
              disabled={disabled}
              onChange={(next) => onChange(items.map((old, i) => (i === index ? next : old)))}
            />
          </div>
          <IconButton
            type="button"
            variant="transparent"
            aria-label={`Remove ${field.name} ${index + 1}`}
            onClick={() => onChange(items.filter((_, i) => i !== index))}
          >
            <X />
          </IconButton>
        </div>
      ))}
      <Button
        type="button"
        size="small"
        variant="secondary"
        className="self-start"
        aria-label={`Add another ${field.name}`}
        onClick={() => onChange([...items, null])}
      >
        Add another
      </Button>
    </div>
  )
}
