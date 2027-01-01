import {
  Button,
  ConditionRow,
  Input,
  Label,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useId } from "react"
import { ScaledInput } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { FieldConditionValue } from "../customFields/FieldConditionValue"
import type { ConditionField } from "../customFields/useConditionFields"
import { currencyFractionDigits } from "../prices/money"
import type { RuleCondition } from "./collectionsForm"

type Field = RuleCondition["field"]
type Op = RuleCondition["op"]
export type RuleField = ConditionField<Field>

const TEXT_OPS = ["is", "is_not", "contains", "not_contains", "starts_with"] as const
const PRICE_OPS = ["less_than", "more_than"] as const
/** What every product has. */
export const PRODUCT_FIELDS: RuleField[] = [
  { value: "name", label: m.product_name(), ops: TEXT_OPS },
  { value: "vendor", label: m.brand(), ops: TEXT_OPS },
  { value: "type", label: m.product_type(), ops: TEXT_OPS },
  { value: "tag", label: m.tag(), ops: TEXT_OPS },
  { value: "sku", label: m.sku(), ops: TEXT_OPS },
  { value: "price", label: m.price(), ops: PRICE_OPS },
]
const OP_LABELS: Record<Op, string> = {
  is: m.is(),
  is_not: m.is_not(),
  contains: m.contains(),
  not_contains: m.does_not_contain(),
  starts_with: m.starts_with(),
  less_than: m.is_less_than(),
  more_than: m.is_more_than(),
}
const DAY_LABELS = { ...OP_LABELS, less_than: m.is_before(), more_than: m.is_after() }

const startOf = ({ value, ops, definition }: RuleField): RuleCondition => ({
  field: value,
  op: ops[0] ?? "is",
  value: definition?.type === "boolean" ? "true" : "",
})

function Choice<T extends string>({
  label,
  value,
  options,
  disabled,
  quiet = false,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  disabled: boolean
  /** Reads as the name of the condition. */
  quiet?: boolean
  onChange: (value: T) => void
}) {
  const Trigger = quiet ? QuietSelectTrigger : SelectTrigger
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as T)}>
      <Trigger
        aria-label={label}
        className={quiet ? "font-medium text-foreground" : "w-auto min-w-28"}
      >
        <SelectValue />
      </Trigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Conditions on products: brand, type, tag, name, SKU, price or the shop's own fields. */
export function RuleConditions({
  fields,
  first = fields[0],
  conditions,
  label = m.conditions(),
  addLabel = m.add_condition(),
  max = 20,
  disabled,
  onChange,
}: {
  fields: RuleField[]
  /** What a new condition starts with. */
  first?: RuleField
  conditions: RuleCondition[]
  label?: string
  addLabel?: string
  max?: number
  disabled: boolean
  onChange: (conditions: RuleCondition[]) => void
}) {
  const currency = useChannelCurrency()
  const id = useId()
  const replace = (index: number, patch: Partial<RuleCondition>) =>
    onChange(conditions.map((item, at) => (at === index ? { ...item, ...patch } : item)))

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <Label>{label}</Label>
      {conditions.map((condition, index) => {
        const price = condition.field === "price"
        const field = fields.find(({ value }) => value === condition.field)
        const definition = field?.definition
        const valueLabel = m.value_of_condition({ index: index + 1 })
        const value = { "aria-label": valueLabel, value: condition.value }
        const opLabels = definition?.type === "date" ? DAY_LABELS : OP_LABELS
        return (
          <ConditionRow
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
            key={index}
            label={field?.label ?? ""}
            removeLabel={m.remove_condition({ index: index + 1 })}
            onRemove={
              disabled ? undefined : () => onChange(conditions.filter((_, at) => at !== index))
            }
          >
            <Choice
              label={m.field_of_condition({ index: index + 1 })}
              value={condition.field}
              options={fields}
              disabled={disabled}
              quiet
              onChange={(next) => {
                const chosen = fields.find((item) => item.value === next)
                if (!chosen) return
                // what was typed still fits another text of the same kind
                const same = chosen.ops === field?.ops && !chosen.definition && !definition
                replace(index, same ? { field: next } : startOf(chosen))
              }}
            />
            <Choice
              label={m.comparison_of_condition({ index: index + 1 })}
              value={condition.op}
              options={(field?.ops ?? [condition.op]).map((op) => ({
                value: op,
                label: opLabels[op],
              }))}
              disabled={disabled}
              onChange={(op) => replace(index, { op })}
            />
            <div className="min-w-40 flex-1">
              {definition ? (
                <FieldConditionValue
                  id={`${id}-${index}`}
                  label={valueLabel}
                  definition={definition}
                  op={condition.op}
                  value={condition.value}
                  disabled={disabled}
                  onChange={(next) => replace(index, { value: next })}
                />
              ) : price ? (
                <ScaledInput
                  {...value}
                  digits={currency ? currencyFractionDigits(currency) : 0}
                  placeholder={currency ?? undefined}
                  onChange={(next) => replace(index, { value: next })}
                />
              ) : (
                <Input
                  {...value}
                  maxLength={200}
                  onChange={(event) => replace(index, { value: event.target.value })}
                />
              )}
            </div>
          </ConditionRow>
        )
      })}
      {disabled || !first || conditions.length >= max ? null : (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => onChange([...conditions, startOf(first)])}
        >
          <Plus aria-hidden />
          {addLabel}
        </Button>
      )}
    </fieldset>
  )
}
