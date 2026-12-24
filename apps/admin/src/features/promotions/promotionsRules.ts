import { m } from "../../paraglide/messages.js"
import type { RuleDef } from "./promotionsRegistry"

export type { RuleDef, RuleFieldDef, RuleFieldKind } from "./promotionsRegistry"
export { ACTION_DEFS, CONDITION_DEFS } from "./promotionsRegistry"

/** One rule as edited in the form: integers and lists stay text until submit. */
export type RuleForm = { id: string; code: string; args: Record<string, string | boolean> }

export type RuleInput = { code: string; args: Record<string, unknown> }

let nextRuleId = 0
function newRuleId(): string {
  nextRuleId += 1
  return `rule-${nextRuleId}`
}

export function findDef(defs: RuleDef[], code: string): RuleDef | undefined {
  return defs.find((def) => def.code === code)
}

/** A fresh rule with every field at its neutral value. */
export function emptyRule(def: RuleDef): RuleForm {
  const args: Record<string, string | boolean> = {}
  for (const field of def.fields) {
    args[field.name] = field.kind === "bool" ? (field.defaultValue ?? false) : ""
  }
  return { id: newRuleId(), code: def.code, args }
}

/** Stored `args` → editable values; unknown keys are ignored (the registry owns the shape). */
export function ruleToForm(code: string, args: Record<string, unknown>, defs: RuleDef[]): RuleForm {
  const def = findDef(defs, code)
  if (!def) return { id: newRuleId(), code, args: {} }
  const values: Record<string, string | boolean> = {}
  for (const field of def.fields) {
    const value = args[field.name]
    if (field.kind === "bool") {
      values[field.name] = typeof value === "boolean" ? value : (field.defaultValue ?? false)
    } else if (field.kind === "records") {
      values[field.name] = Array.isArray(value) ? value.join(", ") : ""
    } else {
      values[field.name] = typeof value === "number" ? String(value) : ""
    }
  }
  return { id: newRuleId(), code, args: values }
}

function rangeOf(field: RuleDef["fields"][number]): string {
  if (field.scale === "percent") return m.more_than_0_and_at_most_100_with()
  if (field.scale === "money") return m.a_valid_amount()
  if (field.max !== undefined) return m.between_and({ min: field.min ?? 0, max: field.max })
  if (field.min !== undefined) return m.at_least_2({ min: field.min })
  return m.a_valid_integer()
}

/** One form rule → contract rule, or the first readable error. */
export function parseRule(rule: RuleForm, def: RuleDef): { rule?: RuleInput; error?: string } {
  const args: Record<string, unknown> = {}
  for (const field of def.fields) {
    const raw = rule.args[field.name]
    if (field.kind === "bool") {
      args[field.name] = typeof raw === "boolean" ? raw : (field.defaultValue ?? false)
      continue
    }
    const text = typeof raw === "string" ? raw.trim() : ""
    if (text === "") {
      if (field.optional) continue
      return { error: m.is_required_2({ label: def.label, label2: field.label }) }
    }
    if (field.kind === "int") {
      const value = Number(text)
      const inRange =
        Number.isInteger(value) &&
        (field.min === undefined || value >= field.min) &&
        (field.max === undefined || value <= field.max)
      if (!inRange) {
        return {
          error: m.must_be({ label: def.label, label2: field.label, field: rangeOf(field) }),
        }
      }
      args[field.name] = value
      continue
    }
    // a number is the row id of a deleted record; it goes back as it came
    const values = text
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    if (values.length === 0) {
      return { error: m.is_required_2({ label: def.label, label2: field.label }) }
    }
    args[field.name] = values
  }
  return { rule: { code: def.code, args } }
}

/** Parses a whole rule list; invalid rules are reported and left out of `rules`. */
export function parseRules(
  rules: RuleForm[],
  defs: RuleDef[],
): { rules: RuleInput[]; errors: string[] } {
  const parsed: RuleInput[] = []
  const errors: string[] = []
  rules.forEach((rule, index) => {
    const def = findDef(defs, rule.code)
    if (!def) {
      errors.push(m.rule_uses_an_unknown_operation({ index: index + 1 }))
      return
    }
    const result = parseRule(rule, def)
    if (result.rule) parsed.push(result.rule)
    else if (result.error) errors.push(result.error)
  })
  return { rules: parsed, errors }
}
