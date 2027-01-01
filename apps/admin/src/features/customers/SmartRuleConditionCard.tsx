import {
  ConditionRow,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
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
  ">=": m.at_least(),
  "<=": m.at_most(),
  "=": m.exactly(),
  within_days: m.in_the_last_days(),
  older_than_days: m.more_than_days_ago(),
  in: m.is_one_of(),
  not_in: m.is_none_of(),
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
    <ConditionRow label={label} removeLabel={m.remove_condition_2({ label })} onRemove={onRemove}>
      <Select value={key} onValueChange={(next) => onChange(emptyCondition(next as RuleFieldKey))}>
        <QuietSelectTrigger aria-label={m.field()} className="font-medium text-foreground">
          <SelectValue />
        </QuietSelectTrigger>
        <SelectContent>
          {RULE_FIELDS.map((field) => (
            <SelectItem key={field.key} value={field.key}>
              {field.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {operators.length > 0 ? (
        <Select
          value={
            (condition as CountDraft | TotalPaidDraft | DateDraft | LabelDraft | SourceDraft).op
          }
          onValueChange={(op) => onChange({ ...condition, op } as SmartRuleCondition)}
        >
          <SelectTrigger aria-label={m.operator()} className="w-auto">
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
      ) : null}
      <div className="min-w-48 flex-1">
        <SmartRuleValueInput condition={condition} onChange={onChange} />
      </div>
    </ConditionRow>
  )
}
