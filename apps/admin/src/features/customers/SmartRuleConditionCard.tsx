import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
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
    <div className="flex flex-col gap-2 rounded-md border bg-card p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <Label>{m.field()}</Label>
          <Select
            value={key}
            onValueChange={(next) => onChange(emptyCondition(next as RuleFieldKey))}
          >
            <SelectTrigger aria-label={m.field()}>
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
            <Label>{m.operator()}</Label>
            <Select
              value={
                (condition as CountDraft | TotalPaidDraft | DateDraft | LabelDraft | SourceDraft).op
              }
              onValueChange={(op) => onChange({ ...condition, op } as SmartRuleCondition)}
            >
              <SelectTrigger aria-label={m.operator()} className="w-fit min-w-40">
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
          aria-label={m.remove_condition_2({ label })}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
          {m.remove_2()}
        </Button>
      </div>
      <SmartRuleValueInput condition={condition} onChange={onChange} />
    </div>
  )
}
