import { facets, facetValues } from "@openmers/db"
import { eq, inArray } from "drizzle-orm"
import type { Db } from "../../../platform"
import type { CollectionFilterOp } from "./resolveFilters"
import { CollectionError } from "./types"

/** The only rule operation today: membership by selected facet values. */
export const FACET_RULE_CODE = "facetValues"
/** Keeps the value lookup (facet code + value code per value) under D1's bound-parameter limit. */
export const MAX_RULE_VALUES = 40

export type CollectionRuleMatch = "all" | "any"
export type CollectionRuleValue = { facetCode: string; code: string }
export type CollectionRule = { match: CollectionRuleMatch; values: CollectionRuleValue[] }

/** Stored form; facet values are kept by internal id so a renamed code does not break the rule. */
export type StoredRule = { match: CollectionRuleMatch; facetValueIds: number[] }

/** The facet rule of stored `filters`, or `null` for a manual collection. */
export function ruleOf(
  filters: readonly CollectionFilterOp[] | null | undefined,
): StoredRule | null {
  const op = filters?.find((entry) => entry.code === FACET_RULE_CODE)
  if (!op) return null
  const match = op.args.match === "any" ? "any" : "all"
  const ids = Array.isArray(op.args.facetValueIds) ? op.args.facetValueIds : []
  return { match, facetValueIds: ids.filter((id): id is number => Number.isSafeInteger(id)) }
}

/** Whether a variant carrying `valueIds` (its own plus its product's) satisfies the rule. */
export function ruleMatches(rule: StoredRule, valueIds: ReadonlySet<number>): boolean {
  if (rule.facetValueIds.length === 0) return false
  return rule.match === "any"
    ? rule.facetValueIds.some((id) => valueIds.has(id))
    : rule.facetValueIds.every((id) => valueIds.has(id))
}

/**
 * Validates a rule input and resolves its values to stored `filters`. `undefined` keeps the stored
 * filters, `null` makes the collection manual (its current members stay as manual members).
 */
export async function resolveRuleFilters(
  db: Db,
  rule: CollectionRule | null | undefined,
): Promise<CollectionFilterOp[] | null | undefined> {
  if (rule === undefined || rule === null) return rule
  if (rule.match !== "all" && rule.match !== "any") {
    throw new CollectionError("INVALID_INPUT", "rule match must be all or any")
  }
  const values = rule.values.map((value) => ({
    facetCode: value.facetCode.trim(),
    code: value.code.trim(),
  }))
  if (values.length === 0 || values.length > MAX_RULE_VALUES) {
    throw new CollectionError("INVALID_INPUT", `a rule needs 1 to ${MAX_RULE_VALUES} facet values`)
  }
  const keys = values.map((value) => `${value.facetCode}:${value.code}`)
  if (new Set(keys).size !== keys.length) {
    throw new CollectionError("INVALID_INPUT", "duplicate rule facet value")
  }
  const rows = await db
    .select({ id: facetValues.id, facetCode: facets.code, code: facetValues.code })
    .from(facetValues)
    .innerJoin(facets, eq(facets.id, facetValues.facetId))
    .where(inArray(facets.code, [...new Set(values.map((value) => value.facetCode))]))
  const byKey = new Map(rows.map((row) => [`${row.facetCode}:${row.code}`, row.id]))
  const missing = keys.filter((key) => !byKey.has(key))
  if (missing.length > 0) {
    throw new CollectionError("INVALID_INPUT", `unknown facet value: ${missing.join(", ")}`)
  }
  const facetValueIds = keys.map((key) => byKey.get(key) as number)
  return [{ code: FACET_RULE_CODE, args: { match: rule.match, facetValueIds } }]
}

/** The rule as the admin sees it (codes, not ids); values deleted since are dropped. */
export async function describeRule(
  db: Db,
  filters: readonly CollectionFilterOp[] | null | undefined,
): Promise<CollectionRule | null> {
  const rule = ruleOf(filters)
  if (!rule) return null
  if (rule.facetValueIds.length === 0) return { match: rule.match, values: [] }
  const rows = await db
    .select({ id: facetValues.id, facetCode: facets.code, code: facetValues.code })
    .from(facetValues)
    .innerJoin(facets, eq(facets.id, facetValues.facetId))
    .where(inArray(facetValues.id, rule.facetValueIds))
  const byId = new Map(rows.map((row) => [row.id, { facetCode: row.facetCode, code: row.code }]))
  return {
    match: rule.match,
    values: rule.facetValueIds.flatMap((id) => byId.get(id) ?? []),
  }
}

/** Manual add/remove/reorder writes refuse a rule-based collection: its rule owns the membership. */
export function assertManualCollection(filters: readonly CollectionFilterOp[] | null): void {
  if (ruleOf(filters)) {
    throw new CollectionError(
      "INVALID_INPUT",
      "rule-based collection: members follow its rule and cannot be edited by hand",
    )
  }
}
