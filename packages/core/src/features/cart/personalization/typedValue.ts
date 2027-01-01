import type { PersonalizationField } from "./schema"

type TypedField = Exclude<PersonalizationField, { type: "text" | "select" | "image" | "boolean" }>

const real = (day: string) =>
  !Number.isNaN(Date.parse(`${day}T00:00:00Z`)) &&
  new Date(`${day}T00:00:00Z`).toISOString().startsWith(day)

/** Why an answer is refused, or null when it is one of its type. */
export function typedProblem(field: TypedField, value: string): string | null {
  if (value.length > 2000) return "MAX_LENGTH"
  switch (field.type) {
    case "integer":
    case "decimal": {
      const form = field.type === "integer" ? /^-?\d{1,15}$/ : /^-?\d{1,15}(\.\d{1,9})?$/
      if (!form.test(value)) return "INVALID_TYPE"
      const number = Number(value)
      return number < (field.min ?? number) || number > (field.max ?? number)
        ? "OUT_OF_RANGE"
        : null
    }
    case "date":
      return /^\d{4}-\d{2}-\d{2}$/.test(value) && real(value) ? null : "INVALID_TYPE"
    case "dateTime":
      return /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(value) && real(value.slice(0, 10))
        ? null
        : "INVALID_TYPE"
    case "email":
      return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(value) ? null : "INVALID_TYPE"
    case "url":
      return /^https?:\/\//i.test(value) && URL.canParse(value) ? null : "INVALID_TYPE"
    case "color":
      return /^#[0-9a-f]{6}$/i.test(value) ? null : "INVALID_TYPE"
  }
}
