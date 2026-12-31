import {
  Button,
  Hint,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
} from "@openmers/ui"
import { Trash2 } from "@openmers/ui/icons"
import { m } from "../../paraglide/messages.js"
import { emptyRule, findDef, type RuleDef, type RuleForm } from "./promotionsRules"
import { RuleFields } from "./RuleFields"

type Props = {
  title: string
  addLabel: string
  /** Shown while the list has no rule: what that means for the promotion. */
  empty: string
  defs: RuleDef[]
  rules: RuleForm[]
  disabled: boolean
  error?: string
  onChange: (rules: RuleForm[]) => void
}

/** Edits a list of condition or action rules with structured fields from the operation registry. */
export function RuleEditor({
  title,
  addLabel,
  empty,
  defs,
  rules,
  disabled,
  error,
  onChange,
}: Props) {
  function add(code: string) {
    const def = findDef(defs, code)
    if (def) onChange([...rules, emptyRule(def)])
  }

  function replace(index: number, next: RuleForm) {
    onChange(rules.map((rule, at) => (at === index ? next : rule)))
  }

  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <legend className="text-sm font-medium text-foreground">{title}</legend>
      {rules.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {empty}
        </Text>
      ) : null}
      {rules.map((rule, index) => {
        const def = findDef(defs, rule.code)
        if (!def) return null
        return (
          <div key={rule.id} className="flex flex-col gap-3 rounded-lg border bg-card p-3">
            <div className="flex items-end gap-2">
              <div className="flex flex-1 flex-col gap-1">
                <Label htmlFor={`rule-${rule.id}-code`}>{m.type_2({ title })}</Label>
                <Select
                  value={rule.code}
                  disabled={disabled}
                  onValueChange={(code) => {
                    const nextDef = findDef(defs, code)
                    if (nextDef) replace(index, emptyRule(nextDef))
                  }}
                >
                  <SelectTrigger id={`rule-${rule.id}-code`} aria-label={m.type_2({ title })}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {defs.map((option) => (
                      <SelectItem key={option.code} value={option.code}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {disabled ? null : (
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  aria-label={m.remove_rule({ label: def.label })}
                  onClick={() => onChange(rules.filter((_, at) => at !== index))}
                >
                  <Trash2 aria-hidden />
                  {m.remove_2()}
                </Button>
              )}
            </div>
            <Text size="small" className="text-muted-foreground">
              {def.description}
            </Text>
            <RuleFields
              def={def}
              rule={rule}
              disabled={disabled}
              onChange={(next) => replace(index, next)}
            />
          </div>
        )
      })}
      {error ? (
        <Hint variant="error" aria-live="polite" data-error>
          {error}
        </Hint>
      ) : null}
      {disabled ? null : (
        <div className="flex flex-col gap-1">
          <Label htmlFor={`rule-add-${title}`}>{addLabel}</Label>
          <Select value="" onValueChange={add} disabled={disabled}>
            <SelectTrigger
              id={`rule-add-${title}`}
              aria-label={addLabel}
              className="w-fit min-w-48"
            >
              <SelectValue placeholder={addLabel} />
            </SelectTrigger>
            <SelectContent>
              {defs.map((def) => (
                <SelectItem key={def.code} value={def.code}>
                  {def.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </fieldset>
  )
}
