import {
  Button,
  cn,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { Plus, X } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { SmartRuleConditionCard } from "./SmartRuleConditionCard"
import {
  countLeaves,
  emptyCondition,
  emptyGroup,
  RULE_FIELDS,
  RULE_MAX_CONDITIONS,
  RULE_MAX_DEPTH,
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
    <div
      className={cn(
        "flex flex-col items-start gap-2",
        depth > 1 && "squircle w-full rounded-(--radius-popover) border border-divider p-2",
      )}
    >
      <div className="flex w-full items-center gap-2">
        <Select
          value={group.mode}
          onValueChange={(mode) => onChange({ ...group, mode: mode as "all" | "any" })}
        >
          <SelectTrigger aria-label={m.combine_conditions()} className="w-auto">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{m.match_all()}</SelectItem>
            <SelectItem value="any">{m.match_any()}</SelectItem>
          </SelectContent>
        </Select>
        {onRemove ? (
          <IconButton
            type="button"
            size="small"
            variant="transparent"
            className="ms-auto"
            aria-label={m.remove_group()}
            title={m.remove_group()}
            onClick={onRemove}
          >
            <X aria-hidden />
          </IconButton>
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
      <div className="flex flex-wrap gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="small" variant="secondary" disabled={!canAdd}>
              <Plus aria-hidden />
              {m.add_condition()}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {RULE_FIELDS.map((field) => (
              <DropdownMenuItem
                key={field.key}
                onSelect={() =>
                  onChange({
                    ...group,
                    conditions: [...group.conditions, emptyCondition(field.key)],
                  })
                }
              >
                {field.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        {depth < RULE_MAX_DEPTH && canAdd ? (
          <Button
            type="button"
            size="small"
            variant="transparent"
            onClick={() => onChange({ ...group, conditions: [...group.conditions, emptyGroup()] })}
          >
            <Plus aria-hidden />
            {m.add_group()}
          </Button>
        ) : null}
      </div>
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
