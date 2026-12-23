import {
  canTranslate,
  type FieldCreate,
  type FieldDefinition,
  type FieldEntity,
  type FieldPatch,
  type FieldType,
  limitLabel,
} from "./fieldTypes"

export type FieldForm = {
  name: string
  key: string
  type: FieldType
  description: string
  list: boolean
  translated: boolean
  public: boolean
  min: string
  max: string
  /** One allowed text per line. */
  choices: string
  /** What a reference points at. */
  to: string
  labels: Record<string, string>
}

export const emptyField: FieldForm = {
  name: "",
  key: "",
  type: "text",
  description: "",
  list: false,
  translated: false,
  public: true,
  min: "",
  max: "",
  choices: "",
  to: "product",
  labels: {},
}

export const toFieldForm = (field: FieldDefinition): FieldForm => ({
  name: field.name,
  key: field.key,
  type: field.type,
  description: field.description ?? "",
  list: field.list,
  translated: field.translated,
  public: field.public,
  min: field.rules.min?.toString() ?? "",
  max: field.rules.max?.toString() ?? "",
  choices: field.rules.choices?.join("\n") ?? "",
  to: field.rules.to ?? "product",
  labels: field.labels,
})

const numberOf = (value: string) => {
  const parsed = value.trim() === "" ? Number.NaN : Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function patchOf(form: FieldForm) {
  const limited = limitLabel(form.type) !== null
  const choices = form.choices
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    rules: {
      min: limited ? numberOf(form.min) : undefined,
      max: limited ? numberOf(form.max) : undefined,
      choices: form.type === "text" && choices.length > 0 ? choices : undefined,
      to: form.type === "reference" ? form.to : undefined,
    },
    public: form.public,
    labels: form.labels,
  } satisfies FieldPatch
}

export const toFieldPatch: (form: FieldForm) => FieldPatch = patchOf

export function toFieldCreate(entity: FieldEntity, form: FieldForm): FieldCreate {
  return {
    ...patchOf(form),
    entity,
    type: form.type,
    key: form.key.trim() || undefined,
    list: form.list,
    translated: form.translated && canTranslate(form.type) && form.choices.trim() === "",
  }
}
