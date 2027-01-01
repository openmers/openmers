import type { ConditionOp } from "@openmers/contract/fieldUses"
import type { FieldCondition } from "../../fieldDefinitions"

export type RuleCondition = {
  field: "name" | "vendor" | "type" | "tag" | "sku" | "price" | FieldCondition["field"]
  op: ConditionOp
  value: string
}

/** What the conditions of a rule are compared with, for one variant. */
export type RuleFacts = {
  /** The product's name in every language. */
  name: string[]
  vendor: string | null
  type: string | null
  tags: string[]
  sku: string
  /** Minor units; `null` without a price. */
  price: number | null
  /** Texts of the custom fields that are filled in, by `product:key` and `variant:key`. */
  custom: Record<string, string[]>
}

const fold = (text: string) => text.trim().normalize("NFC").toLowerCase()

/** Numbers by value; dates are written so that they sort as texts. */
function below(a: string, b: string): boolean {
  const [x, y] = [Number(a), Number(b)]
  return Number.isNaN(x) || Number.isNaN(y) ? a < b : x < y
}

function texts(field: RuleCondition["field"], facts: RuleFacts): string[] {
  if (field.includes(":")) return facts.custom[field] ?? []
  if (field === "name") return facts.name
  if (field === "tag") return facts.tags
  const one = field === "vendor" ? facts.vendor : field === "type" ? facts.type : facts.sku
  return one === null ? [] : [one]
}

/** Several names or tags: one that fits is enough, and a "not" needs that none does. */
export function conditionHolds({ field, op, value }: RuleCondition, facts: RuleFacts): boolean {
  if (field === "price") {
    if (facts.price === null) return false
    return op === "less_than" ? facts.price < Number(value) : facts.price > Number(value)
  }
  const wanted = fold(value)
  const some = (fits: (text: string) => boolean) => texts(field, facts).map(fold).some(fits)
  if (op === "is") return some((text) => text === wanted)
  if (op === "is_not") return !some((text) => text === wanted)
  if (op === "contains") return some((text) => text.includes(wanted))
  if (op === "not_contains") return !some((text) => text.includes(wanted))
  if (op === "less_than") return some((text) => below(text, wanted))
  if (op === "more_than") return some((text) => below(wanted, text))
  return some((text) => text.startsWith(wanted))
}
