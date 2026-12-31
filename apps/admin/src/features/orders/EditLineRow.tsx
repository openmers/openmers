import { Button, Input, Text } from "@openmers/ui"
import { Trash2, Undo2 } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"

type EditableLine = {
  id: string
  name: string
  sku: string | null
  quantity: number
}

/** One order line inside the amendment panel: its current quantity and a remove/undo toggle. */
export function EditLineRow({
  line,
  quantity,
  removed,
  disabled,
  onQuantity,
  onToggleRemoved,
}: {
  line: EditableLine
  quantity: number
  removed: boolean
  disabled: boolean
  onQuantity: (value: number) => void
  onToggleRemoved: () => void
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3">
      <div className="flex flex-col">
        <Text size="small" weight="plus">
          {line.name}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {m.ordered_3({ sku: line.sku ?? "-", quantity: line.quantity })}
        </Text>
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="number"
          min={1}
          max={1_000_000}
          className="w-28"
          aria-label={m.quantity_for({ name: line.name })}
          disabled={removed || disabled}
          value={quantity}
          onChange={(event) => onQuantity(Number(event.target.value))}
        />
        <Button
          type="button"
          size="small"
          variant="secondary"
          disabled={disabled}
          onClick={onToggleRemoved}
        >
          {removed ? <Undo2 aria-hidden /> : <Trash2 aria-hidden />}
          {removed ? m.undo() : m.remove_2()}
        </Button>
      </div>
    </div>
  )
}
