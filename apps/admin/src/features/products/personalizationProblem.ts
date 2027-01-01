import { m } from "../../paraglide/messages.js"
import {
  cleanOptions,
  isNumber,
  isRecord,
  MAX_FIELDS,
  type PersonalizationFieldValues,
  type PersonalizationValues,
} from "./personalizationForm"
import { patternProblem } from "./personalizationPattern"
import { surchargeProblem } from "./personalizationSurcharge"

const MAX_OPTIONS = 50

/** What keeps one row from being saved; `position` is its number in the list. */
export function rowProblem(row: PersonalizationFieldValues, position: number): string | null {
  if (!row.key && !row.label.trim()) return m.field_write_a_label({ position })
  const extra = surchargeProblem(row.surcharge, position)
  if (extra) return extra
  if (isNumber(row.type) && row.min !== "" && row.max !== "" && Number(row.min) > Number(row.max)) {
    return m.field_3({ position, problem: m.the_lowest_is_above_the_highest() })
  }
  if (row.type === "select") {
    const options = cleanOptions(row.options)
    if (options.length === 0) return m.field_add_at_least_one_option({ position })
    if (options.length > MAX_OPTIONS) return m.field_at_most_options({ position, max: MAX_OPTIONS })
  }
  if (row.type === "text") {
    const maxLength = Number.parseInt(row.maxLength, 10)
    if (!Number.isInteger(maxLength) || maxLength < 1 || maxLength > 1000) {
      return m.field_max_length_must_be_between_1_and({ position })
    }
    const source = isRecord(row.source) ? row.source : {}
    if (typeof source.pattern === "string") {
      const problem = patternProblem(source.pattern)
      if (problem) return m.field_3({ position, problem })
    }
  }
  return null
}

/** Client-side mirror of the stored schema; the first problem is shown under the section. */
export function personalizationError(value: PersonalizationValues): string | null {
  if (!value.enabled) return null
  if (value.fields.length === 0) return m.add_at_least_one_field()
  if (value.fields.length > MAX_FIELDS) return m.at_most_fields_are_allowed({ max: MAX_FIELDS })

  for (const [index, row] of value.fields.entries()) {
    const problem = rowProblem(row, index + 1)
    if (problem) return problem
  }
  return null
}
