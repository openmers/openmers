import { type ConditionOp, fieldRef, opsOf } from "@openmers/contract/fieldUses"
import type { Db } from "../../platform"
import { parseFieldValue } from "./parseValue"
import { listFieldDefinitions } from "./queries"
import { type FieldDefinition, FieldError } from "./types"

export type FieldCondition = {
  field: `product:${string}` | `variant:${string}`
  op: ConditionOp
  value: string
}
export type CheckedCondition = FieldCondition & { definition: FieldDefinition }

/** The texts a stored value holds: one, those of a list, or those of every language. */
export function storedTexts(stored: unknown): string[] {
  if (stored === null || stored === undefined) return []
  return typeof stored === "object" ? Object.values(stored).flatMap(storedTexts) : [String(stored)]
}

const NUMBERS = ["integer", "decimal", "rating"]

/** The wanted value the way the field would store it, as a text. */
function wantedText(definition: FieldDefinition, op: ConditionOp, value: string): string {
  const { name, type, rules } = definition
  // a part of a text need not be a whole value
  if (op === "contains" || op === "not_contains" || op === "starts_with") return value
  if (NUMBERS.includes(type)) {
    if (Number.isFinite(Number(value))) return String(Number(value))
    throw new FieldError("FIELD_INVALID", `${name} must be a number`)
  }
  const raw =
    type === "boolean" && (value === "true" || value === "false") ? value === "true" : value
  const parsed = parseFieldValue(
    // limits are for what is written, not for what is looked for
    { type, rules: { choices: rules.choices }, list: false, translated: false },
    raw,
  )
  if (!parsed.ok) throw new FieldError("FIELD_INVALID", `${name} ${parsed.reason}`)
  return String(parsed.value)
}

/** Conditions on custom fields, checked against the definitions that allow this use. */
export async function checkedConditions(
  db: Db,
  conditions: readonly FieldCondition[],
  use: "filter" | "condition",
): Promise<CheckedCondition[]> {
  if (conditions.length === 0) return []
  const definitions = new Map(
    (await listFieldDefinitions(db, ["product", "variant"])).map((definition) => [
      fieldRef(definition) as string,
      definition,
    ]),
  )
  return conditions.map(({ field, op, value }) => {
    const definition = definitions.get(field)
    if (!definition?.rules[use]) {
      throw new FieldError("FIELD_INVALID", `"${field}" is no custom field with rules.${use} on`)
    }
    if (!opsOf(definition).includes(op)) {
      throw new FieldError(
        "FIELD_INVALID",
        `${definition.name} can be compared with: ${opsOf(definition).join(", ")}`,
      )
    }
    return { field, op, value: wantedText(definition, op, value), definition }
  })
}
