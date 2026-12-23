export type RuleCondition = {
  field: "name" | "vendor" | "type" | "tag" | "sku" | "price"
  op: "is" | "is_not" | "contains" | "not_contains" | "starts_with" | "less_than" | "more_than"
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
}

const fold = (text: string) => text.trim().normalize("NFC").toLowerCase()

function texts(field: RuleCondition["field"], facts: RuleFacts): string[] {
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
  return some((text) => text.startsWith(wanted))
}
