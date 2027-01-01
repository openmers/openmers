import { PRIVATE_TARGETS } from "@openmers/contract/fieldKinds"
import { canCondition, canFilter, isProductField } from "@openmers/contract/fieldUses"
import { type FieldKind, kindOf, kindParts, ONE_ONLY } from "./fieldKinds"
import {
  canTranslate,
  type FieldCreate,
  type FieldDefinition,
  type FieldEntity,
  type FieldPatch,
  type FieldType,
  limitLabel,
  localTime,
  TEAM_ONLY,
} from "./fieldTypes"

export type FieldForm = {
  name: string
  key: string
  kind: FieldKind
  description: string
  list: boolean
  translated: boolean
  public: boolean
  min: string
  max: string
  choices: string[]
  pattern: string
  precision: string
  /** Sites, separated by commas. */
  domains: string
  fewest: string
  most: string
  filter: boolean
  condition: boolean
  categories: string[]
  labels: Record<string, string>
}

export const emptyField: FieldForm = {
  name: "",
  key: "",
  kind: "text",
  description: "",
  list: false,
  translated: false,
  public: true,
  min: "",
  max: "",
  choices: [""],
  pattern: "",
  precision: "",
  domains: "",
  fewest: "",
  most: "",
  filter: false,
  condition: false,
  categories: [],
  labels: {},
}

const limitText = (type: FieldType, value: number | undefined): string => {
  if (value === undefined) return ""
  if (type === "date") return new Date(value).toISOString().slice(0, 10)
  return type === "dateTime" ? localTime(value) : String(value)
}

export function toFieldForm(field: FieldDefinition): FieldForm {
  const { rules, type } = field
  return {
    name: field.name,
    key: field.key,
    kind: kindOf(field),
    description: field.description ?? "",
    list: field.list,
    translated: field.translated,
    public: field.public,
    min: limitText(type, rules.min),
    max: limitText(type, rules.max),
    choices: rules.choices?.length ? rules.choices : [""],
    pattern: rules.pattern ?? "",
    precision: rules.precision?.toString() ?? "",
    domains: rules.domains?.join(", ") ?? "",
    fewest: rules.fewest?.toString() ?? "",
    most: rules.most?.toString() ?? "",
    filter: rules.filter ?? false,
    condition: rules.condition ?? false,
    categories: rules.categories ?? [],
    labels: field.labels,
  }
}

const numberOf = (value: string) => {
  const parsed = value.trim() === "" ? Number.NaN : Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}
function limitOf(type: FieldType, value: string): number | undefined {
  if (type !== "date" && type !== "dateTime") return numberOf(value)
  const time = Date.parse(type === "date" ? `${value}T00:00:00Z` : value)
  return Number.isNaN(time) ? undefined : time
}
export const choicesOf = (form: FieldForm) =>
  form.choices.map((choice) => choice.trim()).filter(Boolean)

/** Records that are never shown in the shop, or a record that has no page there. */
export const forTeamOnly = (entity: FieldEntity, kind: FieldKind) =>
  TEAM_ONLY.has(entity) || PRIVATE_TARGETS.has(kind)

/** Which uses a field of this kind can have. */
export function usesOf(entity: FieldEntity, form: FieldForm) {
  const list = form.list && !ONE_ONLY.has(form.kind)
  const field = { entity, list, ...kindParts(form.kind) }
  return {
    filter: canFilter(field),
    condition: canCondition(field),
    categories: isProductField(entity),
  }
}

function patchOf(entity: FieldEntity, form: FieldForm) {
  const can = usesOf(entity, form)
  const { type, rules } = kindParts(form.kind)
  const limited = limitLabel(type) !== null && form.kind !== "choices"
  const sites = form.domains.split(",").flatMap((site) => site.trim() || [])
  const list = form.list && !ONE_ONLY.has(form.kind)
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    rules: {
      ...rules,
      min: limited ? limitOf(type, form.min) : undefined,
      max: limited ? limitOf(type, form.max) : undefined,
      choices: form.kind === "choices" ? choicesOf(form) : undefined,
      pattern: ["text", "id"].includes(form.kind) ? form.pattern.trim() || undefined : undefined,
      precision: type === "decimal" ? numberOf(form.precision) : undefined,
      domains: (type === "url" || type === "link") && sites.length > 0 ? sites : undefined,
      fewest: list ? numberOf(form.fewest) : undefined,
      most: list ? numberOf(form.most) : undefined,
      filter: (can.filter && form.filter) || undefined,
      condition: (can.condition && form.condition) || undefined,
      categories: can.categories && form.categories.length > 0 ? form.categories : undefined,
    },
    public: form.public && !PRIVATE_TARGETS.has(form.kind),
    labels: form.labels,
  } satisfies FieldPatch
}

export const toFieldPatch: (entity: FieldEntity, form: FieldForm) => FieldPatch = patchOf

export function toFieldCreate(entity: FieldEntity, form: FieldForm): FieldCreate {
  const { type } = kindParts(form.kind)
  return {
    ...patchOf(entity, form),
    entity,
    type,
    key: form.key.trim() || undefined,
    list: form.list && !ONE_ONLY.has(form.kind),
    translated: form.translated && canTranslate(type) && form.kind !== "choices",
  }
}

/** Whether there is enough to save. */
export const isComplete = (form: FieldForm) =>
  form.name.trim() !== "" && (form.kind !== "choices" || choicesOf(form).length > 0)
