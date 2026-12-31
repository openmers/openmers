import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { PromotionAdminError, type PromotionRule, type PromotionRuleInput } from "./types"

// Rules are stored with row ids, because the cart compares numbers. Outside, a record is known by its
// public id only, so the admin and the agent write and read those.
const TABLES = {
  productIds: "products",
  variantIds: "product_variants",
  collectionIds: "collections",
  groupIds: "customer_groups",
  companyIds: "companies",
  customerIds: "customers",
  buyProductIds: "products",
  buyVariantIds: "product_variants",
  buyCollectionIds: "collections",
  getProductIds: "products",
  getVariantIds: "product_variants",
  getCollectionIds: "collections",
  exceptProductIds: "products",
  setProductIds: "products",
} as const
type RefArg = keyof typeof TABLES
const REF_ARGS = Object.keys(TABLES) as RefArg[]

type Rules = readonly { code: string; args?: Record<string, unknown> }[]

async function lookup(
  p: Pick<Platform, "batch">,
  rules: Rules,
  match: "id" | "public_id",
): Promise<Map<string, Record<string, unknown>>> {
  const wanted = REF_ARGS.flatMap((arg) => {
    const values = rules.flatMap((rule) => (Array.isArray(rule.args?.[arg]) ? rule.args[arg] : []))
    const keys = values.filter((v) => typeof v === (match === "id" ? "number" : "string"))
    return keys.length > 0 ? [{ arg, keys }] : []
  })
  if (wanted.length === 0) return new Map()
  const results = await p.batch(
    wanted.map(({ arg, keys }) =>
      sqlStatement(sql`SELECT "id", "public_id" FROM ${sql.identifier(TABLES[arg])}
        WHERE ${sql.identifier(match)} IN (SELECT "value" FROM json_each(${JSON.stringify(keys)}))`),
    ),
  )
  return new Map(
    wanted.flatMap(({ arg }, index) =>
      (results[index] ?? []).map((row) => [`${arg}:${row[match]}`, row] as const),
    ),
  )
}

function mapRefs(
  rule: { args?: Record<string, unknown> },
  replace: (arg: RefArg, value: unknown) => unknown,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(rule.args ?? {}).map(([name, value]) =>
      name in TABLES && Array.isArray(value)
        ? [name, value.map((item) => replace(name as RefArg, item))]
        : [name, value],
    ),
  )
}

/** Public ids → row ids; an unknown one is refused. A number passes: it is a row that is gone. */
export async function storedRefs(
  p: Pick<Platform, "batch">,
  rules: readonly PromotionRuleInput[],
): Promise<PromotionRuleInput[]> {
  const rows = await lookup(p, rules, "public_id")
  return rules.map((rule) => ({
    code: rule.code,
    args: mapRefs(rule, (arg, value) => {
      if (typeof value !== "string") return value
      const row = rows.get(`${arg}:${value}`)
      if (!row) throw new PromotionAdminError("INVALID_INPUT", `${arg}: ${value} not found`)
      return Number(row.id)
    }),
  }))
}

/**
 * Row ids → public ids. A deleted record keeps its number: dropping it could empty the list, and a
 * rule without a list applies to every product.
 */
export async function publicRefs(
  p: Pick<Platform, "batch">,
  rules: readonly PromotionRule[],
): Promise<PromotionRule[]> {
  const rows = await lookup(p, rules, "id")
  return rules.map((rule) => ({
    code: rule.code,
    args: mapRefs(rule, (arg, value) => {
      const row = rows.get(`${arg}:${value}`)
      return row ? String(row.public_id) : value
    }),
  }))
}
