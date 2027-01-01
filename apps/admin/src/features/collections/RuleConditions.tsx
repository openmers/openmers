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
import { ScaledInput } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { currencyFractionDigits } from "../prices/money"
import type { RuleCondition } from "./collectionsForm"

type Field = RuleCondition["field"]
type Op = RuleCondition["op"]

const FIELDS: { value: Field; label: string }[] = [
  { value: "name", label: m.product_name() },
  { value: "vendor", label: m.brand() },
  { value: "type", label: m.product_type() },
  { value: "tag", label: m.tag() },
  { value: "sku", label: m.sku() },
  { value: "price", label: m.price() },
]
const TEXT_OPS: { value: Op; label: string }[] = [
  { value: "is", label: m.is() },
  { value: "is_not", label: m.is_not() },
  { value: "contains", label: m.contains() },
  { value: "not_contains", label: m.does_not_contain() },
  { value: "starts_with", label: m.starts_with() },
]
const PRICE_OPS: { value: Op; label: string }[] = [
  { value: "less_than", label: m.is_less_than() },
  { value: "more_than", label: m.is_more_than() },
]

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

/** Conditions of an automatic collection: brand, type, tag, name, SKU or price. */
export function RuleConditions({
  conditions,
  disabled,
  onChange,
}: {
  conditions: RuleCondition[]
  disabled: boolean
  onChange: (conditions: RuleCondition[]) => void
}) {
  const currency = useChannelCurrency()
  const replace = (index: number, patch: Partial<RuleCondition>) =>
    onChange(conditions.map((item, at) => (at === index ? { ...item, ...patch } : item)))

  return (
    <fieldset className="flex flex-col gap-2" disabled={disabled}>
      <Label>{m.conditions()}</Label>
      {conditions.map((condition, index) => {
        const price = condition.field === "price"
        const label = m.value_of_condition({ index: index + 1 })
        const value = { "aria-label": label, value: condition.value }
        return (
          <ConditionRow
            // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
            key={index}
            label={FIELDS.find(({ value }) => value === condition.field)?.label ?? ""}
            removeLabel={m.remove_condition({ index: index + 1 })}
            onRemove={
              disabled ? undefined : () => onChange(conditions.filter((_, at) => at !== index))
            }
          >
            <Choice
              label={m.field_of_condition({ index: index + 1 })}
              value={condition.field}
              options={FIELDS}
              disabled={disabled}
              quiet
              onChange={(field) => {
                const same = (field === "price") === price
                replace(index, {
                  field,
                  ...(same ? {} : { op: field === "price" ? "less_than" : "is", value: "" }),
                })
              }}
            />
            <Choice
              label={m.comparison_of_condition({ index: index + 1 })}
              value={condition.op}
              options={price ? PRICE_OPS : TEXT_OPS}
              disabled={disabled}
              onChange={(op) => replace(index, { op })}
            />
            <div className="min-w-40 flex-1">
              {price ? (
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
      {disabled || conditions.length >= 20 ? null : (
        <Button
          type="button"
          size="small"
          variant="secondary"
          className="self-start"
          onClick={() => onChange([...conditions, { field: "tag", op: "is", value: "" }])}
        >
          <Plus aria-hidden />
          {m.add_condition()}
        </Button>
      )}
    </fieldset>
  )
}
