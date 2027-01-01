import { MEASURES, REFERENCE_TARGETS } from "@openmers/contract/fieldKinds"
import { contentTypes } from "@openmers/db"
import { inArray } from "drizzle-orm"
import { personalizationPatternProblem } from "../../lib/textPattern"
import {
  FIELD_ENTITIES,
  FieldError,
  type FieldRules,
  type FieldsCtx,
  type FieldType,
  SHOP_ENTITIES,
} from "./types"

const WITHOUT_LIMITS: ReadonlySet<FieldType> = new Set([
  "boolean",
  "url",
  "link",
  "email",
  "money",
  "language",
  "json",
  "color",
  "reference",
])

/** `Garanti süresi` → `garanti_suresi`. */
export function fieldKeyOf(name: string): string {
  const key = name
    .toLowerCase()
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^[_0-9]+|_+$/g, "")
    .slice(0, 40)
  return key || "field"
}

const refuse = (message: string): never => {
  throw new FieldError("FIELD_INVALID", message)
}

/** The rules only some types have; a rule the type does not know is refused. */
function ownRules(type: FieldType, rules: FieldRules): FieldRules {
  const { measure, files, pattern, precision } = rules
  if ((type === "measurement") !== (measure !== undefined && measure in MEASURES)) {
    refuse("a measurement, and only a measurement, names what it measures")
  }
  if (files && rules.to !== "file") refuse("only a file can be limited to images or videos")
  if (pattern) {
    if (type !== "text" && type !== "id") refuse("only a single line text can have a pattern")
    const problem = personalizationPatternProblem(pattern)
    if (problem) refuse(problem)
  }
  if (precision !== undefined && type !== "decimal") refuse("only a decimal has a precision")
  const domains = (rules.domains ?? []).map((site) =>
    site
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, ""),
  )
  if (domains.length > 0 && type !== "url" && type !== "link") {
    refuse("only a web address can be limited to sites")
  }
  return {
    ...(measure ? { measure } : {}),
    ...(files ? { files } : {}),
    ...(pattern ? { pattern } : {}),
    ...(precision === undefined ? {} : { precision }),
    ...(domains.length > 0 ? { domains: [...new Set(domains)] } : {}),
  }
}

export function checkedRules(type: FieldType, rules: FieldRules = {}, list = false): FieldRules {
  const { min, max, to, fewest, most } = rules
  if (!list && (fewest !== undefined || most !== undefined)) {
    refuse("only a list has a number of entries")
  }
  if (fewest !== undefined && most !== undefined && fewest > most) {
    refuse("the smallest number of entries is above the largest one")
  }
  if ((type === "reference") !== (to !== undefined)) {
    throw new FieldError(
      "FIELD_INVALID",
      "a reference, and only a reference, names what it points at",
    )
  }
  const choices = [...new Set((rules.choices ?? []).map((choice) => choice.trim()))].filter(Boolean)
  if (choices.length > 0 && type !== "text") {
    throw new FieldError("FIELD_INVALID", "only a single line text can have choices")
  }
  if ((min !== undefined || max !== undefined) && WITHOUT_LIMITS.has(type)) {
    throw new FieldError("FIELD_INVALID", "this type has no smallest or largest value")
  }
  if (min !== undefined && max !== undefined && min > max) {
    throw new FieldError("FIELD_INVALID", "the smallest value is above the largest one")
  }
  return {
    ...(min === undefined ? {} : { min }),
    ...(max === undefined ? {} : { max }),
    ...(choices.length > 0 ? { choices } : {}),
    ...(to === undefined ? {} : { to }),
    ...(fewest === undefined ? {} : { fewest }),
    ...(most === undefined ? {} : { most }),
    ...ownRules(type, rules),
  }
}

export const cleanLabels = (labels: Record<string, string> = {}) =>
  Object.fromEntries(
    Object.entries(labels).flatMap(([lang, label]) => (label.trim() ? [[lang, label.trim()]] : [])),
  )

/** Whether the shop shows this kind of record: a page of its own, or an entry inside other pages. */
export const hasPage = (entity: string) => entity in SHOP_ENTITIES || entity.startsWith("cty_")

/** Every content type named here has to exist; the built-in names pass. */
export async function assertTypes(ctx: FieldsCtx, names: readonly string[]): Promise<void> {
  const known = new Set<string>([...FIELD_ENTITIES, ...REFERENCE_TARGETS])
  const ids = [...new Set(names.filter((name) => !known.has(name)))]
  if (ids.length === 0) return
  const rows = await ctx.platform.db
    .select({ id: contentTypes.publicId })
    .from(contentTypes)
    .where(inArray(contentTypes.publicId, ids))
  if (rows.length !== ids.length) throw new FieldError("FIELD_NOT_FOUND", "content type not found")
}
