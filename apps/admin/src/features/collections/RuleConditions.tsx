import {
  Button,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { ScaledInput } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { currencyFractionDigits } from "../prices/money"
import type { RuleCondition } from "./collectionsForm"

type Field = RuleCondition["field"]
type Op = RuleCondition["op"]

const FIELDS: { value: Field; label: string }[] = [
  { value: "name", label: "Product name" },
  { value: "vendor", label: "Brand" },
  { value: "type", label: "Product type" },
  { value: "tag", label: "Tag" },
  { value: "sku", label: "SKU" },
  { value: "price", label: "Price" },
]
const TEXT_OPS: { value: Op; label: string }[] = [
  { value: "is", label: "is" },
  { value: "is_not", label: "is not" },
  { value: "contains", label: "contains" },
  { value: "not_contains", label: "does not contain" },
  { value: "starts_with", label: "starts with" },
]
const PRICE_OPS: { value: Op; label: string }[] = [
  { value: "less_than", label: "is less than" },
  { value: "more_than", label: "is more than" },
]

function Choice<T extends string>({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  disabled: boolean
  onChange: (value: T) => void
}) {
  return (
    <Select value={value} disabled={disabled} onValueChange={(next) => onChange(next as T)}>
      <SelectTrigger aria-label={label} className="w-40">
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
      <Label>Conditions</Label>
      {conditions.map((condition, index) => {
        const price = condition.field === "price"
        const label = `Value of condition ${index + 1}`
        const value = { "aria-label": label, className: "w-48", value: condition.value }
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity of their own
          <div key={index} className="flex flex-wrap items-center gap-2">
            <Choice
              label={`Field of condition ${index + 1}`}
              value={condition.field}
              options={FIELDS}
              disabled={disabled}
              onChange={(field) => {
                const same = (field === "price") === price
                replace(index, {
                  field,
                  ...(same ? {} : { op: field === "price" ? "less_than" : "is", value: "" }),
                })
              }}
            />
            <Choice
              label={`Comparison of condition ${index + 1}`}
              value={condition.op}
              options={price ? PRICE_OPS : TEXT_OPS}
              disabled={disabled}
              onChange={(op) => replace(index, { op })}
            />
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
            <Button
              type="button"
              size="small"
              variant="transparent"
              aria-label={`Remove condition ${index + 1}`}
              onClick={() => onChange(conditions.filter((_, at) => at !== index))}
            >
              Remove
            </Button>
          </div>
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
          Add condition
        </Button>
      )}
    </fieldset>
  )
}
