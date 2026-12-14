import {
  countLeaves,
  RULE_MAX_CONDITIONS,
  RULE_MAX_DEPTH,
  type SmartRuleCondition,
  type SmartRuleGroup,
} from "./smartGroupRuleFields"

const toInt = (value: string): number => {
  const parsed = Number.parseInt(value.trim(), 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

const splitList = (value: string): string[] =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "")

function toConditionValue(condition: SmartRuleCondition): Record<string, unknown> {
  switch (condition.kind) {
    case "group":
      return toRuleValue(condition)
    case "count":
      return { field: condition.field, op: condition.op, value: toInt(condition.value) }
    case "total_paid":
      return {
        field: "total_paid",
        currency: condition.currency.trim().toUpperCase(),
        op: condition.op,
        value: toInt(condition.value),
      }
    case "date":
      return { field: condition.field, op: condition.op, value: toInt(condition.value) }
    case "flag":
      return { field: condition.field, value: condition.value }
    case "country":
      return {
        field: "country",
        op: "in",
        value: splitList(condition.value).map((code) => code.toUpperCase()),
      }
    case "label":
      return { field: condition.field, op: condition.op, value: splitList(condition.value) }
    case "source":
      return { field: "source", op: condition.op, value: condition.value }
    case "consent":
      return {
        field: "consent",
        channel: condition.channel,
        purpose: condition.purpose,
        value: condition.value,
      }
  }
}

/** Builder draft → stored rule shape (one `all` or `any` key per group). */
export function toRuleValue(group: SmartRuleGroup): Record<string, unknown> {
  return { [group.mode]: group.conditions.map(toConditionValue) }
}

function conditionErrors(condition: SmartRuleCondition, path: string, depth: number): string[] {
  switch (condition.kind) {
    case "group":
      return groupErrors(condition, path, depth + 1)
    case "count":
      return /^\d+$/.test(condition.value.trim()) ? [] : [`${path}: enter a whole number.`]
    case "total_paid": {
      const errors = /^\d+$/.test(condition.value.trim())
        ? []
        : [`${path}: enter an amount in minor units.`]
      if (!/^[A-Za-z]{3}$/.test(condition.currency.trim()))
        errors.push(`${path}: enter a three-letter currency code.`)
      return errors
    }
    case "date":
      return /^\d+$/.test(condition.value.trim()) ? [] : [`${path}: enter a whole number of days.`]
    case "country": {
      const codes = splitList(condition.value)
      if (codes.length === 0) return [`${path}: add at least one country code.`]
      return codes.filter((code) => !/^[A-Za-z]{2}$/.test(code)).length > 0
        ? [`${path}: country codes must be two letters.`]
        : []
    }
    case "label":
      return splitList(condition.value).length === 0 ? [`${path}: add at least one value.`] : []
    case "source":
      return condition.value.length === 0 ? [`${path}: pick at least one source.`] : []
    case "flag":
    case "consent":
      return []
  }
}

function groupErrors(group: SmartRuleGroup, path: string, depth: number): string[] {
  if (group.conditions.length === 0) return [`${path}: add at least one condition.`]
  const errors: string[] = []
  group.conditions.forEach((condition, index) => {
    const itemPath = `${path}.${group.mode}[${index}]`
    if (condition.kind === "group" && depth >= RULE_MAX_DEPTH) {
      errors.push(`${itemPath}: nesting is too deep.`)
      return
    }
    errors.push(...conditionErrors(condition, itemPath, depth))
  })
  return errors
}

/** Draft → API rule plus readable validation errors; the API is only called when there are none. */
export function buildRule(group: SmartRuleGroup): {
  rule: Record<string, unknown>
  errors: string[]
} {
  const errors = groupErrors(group, "rule", 1)
  if (countLeaves(group) > RULE_MAX_CONDITIONS)
    errors.push(`rule: at most ${RULE_MAX_CONDITIONS} conditions are allowed.`)
  return { rule: toRuleValue(group), errors }
}
