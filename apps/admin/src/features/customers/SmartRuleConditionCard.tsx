import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { SmartRuleValueInput } from "./SmartRuleValueInput"
import {
  type CountDraft,
  type DateDraft,
  emptyCondition,
  type LabelDraft,
  RULE_FIELDS,
  type RuleFieldKey,
  type SmartRuleCondition,
  type SourceDraft,
  type TotalPaidDraft,
} from "./smartGroupRule"

const OPERATOR_LABELS: Record<string, string> = {
  ">=": "at least",
  "<=": "at most",
  "=": "exactly",
  within_days: "in the last (days)",
  older_than_days: "more than (days) ago",
  in: "is one of",
  not_in: "is none of",
}

export function fieldKeyOf(condition: SmartRuleCondition): RuleFieldKey {
  switch (condition.kind) {
    case "group":
      return "orders_count"
    case "total_paid":
      return "total_paid"
    case "country":
      return "country"
    case "source":
      return "source"
    case "consent":
      return "consent"
    default:
      return condition.field
  }
}

function operatorOptions(condition: SmartRuleCondition): string[] {
  switch (condition.kind) {
    case "count":
      return [">=", "<=", "="]
    case "total_paid":
      return [">=", "<="]
    case "date":
      return ["within_days", "older_than_days"]
    case "label":
    case "source":
      return ["in", "not_in"]
    default:
      return []
  }
}

/** One leaf condition: field, operator and a typed value input. */
export function SmartRuleConditionCard({
  condition,
  onChange,
  onRemove,
}: {
  condition: SmartRuleCondition
  onChange: (condition: SmartRuleCondition) => void
  onRemove: () => void
}) {
  const operators = operatorOptions(condition)
  const key = fieldKeyOf(condition)
  const label = RULE_FIELDS.find((field) => field.key === key)?.label ?? key
  return (
    <div className="flex flex-col gap-2 rounded-md border bg-card p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <Label>Field</Label>
          <Select
            value={key}
            onValueChange={(next) => onChange(emptyCondition(next as RuleFieldKey))}
          >
            <SelectTrigger aria-label="Field">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RULE_FIELDS.map((field) => (
                <SelectItem key={field.key} value={field.key}>
                  {field.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {operators.length > 0 ? (
          <div className="flex flex-col gap-1">
            <Label>Operator</Label>
            <Select
              value={
                (condition as CountDraft | TotalPaidDraft | DateDraft | LabelDraft | SourceDraft).op
              }
              onValueChange={(op) => onChange({ ...condition, op } as SmartRuleCondition)}
            >
              <SelectTrigger aria-label="Operator" className="w-fit min-w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {operators.map((op) => (
                  <SelectItem key={op} value={op}>
                    {OPERATOR_LABELS[op] ?? op}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <Button
          type="button"
          size="small"
          variant="secondary"
          aria-label={`Remove ${label} condition`}
          onClick={onRemove}
        >
          Remove
        </Button>
      </div>
      <SmartRuleValueInput condition={condition} onChange={onChange} />
    </div>
  )
}
