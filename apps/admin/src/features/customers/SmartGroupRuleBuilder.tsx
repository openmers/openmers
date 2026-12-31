import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { Plus, Trash2 } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { SmartRuleConditionCard } from "./SmartRuleConditionCard"
import {
  countLeaves,
  emptyCondition,
  emptyGroup,
  RULE_FIELDS,
  RULE_MAX_CONDITIONS,
  RULE_MAX_DEPTH,
  type RuleFieldKey,
  type SmartRuleCondition,
  type SmartRuleGroup,
} from "./smartGroupRule"

function ConditionGroup({
  group,
  depth,
  onChange,
  onRemove,
}: {
  group: SmartRuleGroup
  depth: number
  onChange: (group: SmartRuleGroup) => void
  onRemove?: () => void
}) {
  const canAdd = countLeaves(group) < RULE_MAX_CONDITIONS

  const replace = (index: number, condition: SmartRuleCondition) =>
    onChange({
      ...group,
      conditions: group.conditions.map((item, at) => (at === index ? condition : item)),
    })
  const remove = (index: number) =>
    onChange({ ...group, conditions: group.conditions.filter((_, at) => at !== index) })

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label>{m.combine()}</Label>
          <Select
            value={group.mode}
            onValueChange={(mode) => onChange({ ...group, mode: mode as "all" | "any" })}
          >
            <SelectTrigger aria-label={m.combine_conditions()} className="w-fit min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{m.match_all()}</SelectItem>
              <SelectItem value="any">{m.match_any()}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1">
          <Label>{m.add_condition()}</Label>
          <Select
            value=""
            disabled={!canAdd}
            onValueChange={(key) =>
              onChange({
                ...group,
                conditions: [...group.conditions, emptyCondition(key as RuleFieldKey)],
              })
            }
          >
            <SelectTrigger aria-label={m.add_condition()} className="w-fit min-w-48">
              <SelectValue placeholder={m.choose_a_field()} />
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
        {depth < RULE_MAX_DEPTH && canAdd ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => onChange({ ...group, conditions: [...group.conditions, emptyGroup()] })}
          >
            <Plus aria-hidden />
            {m.add_group()}
          </Button>
        ) : null}
        {onRemove ? (
          <Button type="button" size="small" variant="secondary" onClick={onRemove}>
            <Trash2 aria-hidden />
            {m.remove_group()}
          </Button>
        ) : null}
      </div>
      {group.conditions.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.add_a_condition_to_this_group()}
        </Text>
      ) : null}
      {group.conditions.map((condition, index) =>
        condition.kind === "group" ? (
          <ConditionGroup
            key={condition.id}
            group={condition}
            depth={depth + 1}
            onChange={(next) => replace(index, next)}
            onRemove={() => remove(index)}
          />
        ) : (
          <SmartRuleConditionCard
            key={condition.id}
            condition={condition}
            onChange={(next) => replace(index, next)}
            onRemove={() => remove(index)}
          />
        ),
      )}
    </div>
  )
}

/** Structured editor for one smart-group rule; the stored rule shape is produced by `buildRule`. */
export function SmartGroupRuleBuilder({
  rule,
  onChange,
}: {
  rule: SmartRuleGroup
  onChange: (rule: SmartRuleGroup) => void
}) {
  return <ConditionGroup group={rule} depth={1} onChange={onChange} />
}
