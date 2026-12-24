import { m } from "../../paraglide/messages.js"
// Mirrors the built-in calculator argument schemas in
// `packages/core/src/features/shipping/calculators/` for the admin form. The admin bundle must not
// import core; the API still validates every argument against the real schema.

export type TierForm = { id: string; upTo: string; amount: string }
export type CalcValue = string | TierForm[]
export type CalcForm = Record<string, CalcValue>

export type CalcFieldDef = {
  name: string
  label: string
  kind: "int" | "optionalInt" | "tiers"
  min?: number
  hint?: string
  /** Stored in minor units, edited in the currency of the argument set. */
  money?: true
}

export type CalcDef = {
  code: string
  label: string
  description: string
  fields: CalcFieldDef[]
}

const money: CalcFieldDef = {
  name: "amount",
  label: m.amount(),
  kind: "int",
  min: 0,
  money: true,
}

const fallback: CalcFieldDef = {
  name: "fallbackAmount",
  label: m.fallback_amount(),
  kind: "optionalInt",
  min: 0,
  money: true,
  hint: m.used_when_weight_or_size_is_unknown_empty(),
}

const tiers: CalcFieldDef = { name: "tiers", label: m.tiers(), kind: "tiers" }

export const CALCULATOR_DEFS: CalcDef[] = [
  {
    code: "flat",
    label: m.flat_fee(),
    description: m.one_fixed_fee_for_every_order(),
    fields: [{ ...money }],
  },
  {
    code: "freeOver",
    label: m.free_over_threshold(),
    description: m.free_when_the_cart_subtotal_reaches_the_threshold(),
    fields: [{ ...money, name: "threshold", label: m.threshold() }, money],
  },
  {
    code: "weightTier",
    label: m.weight_tiers(),
    description: m.fee_by_the_total_weight_of_physical_items(),
    fields: [tiers, fallback],
  },
  {
    code: "desi",
    label: m.desi_tiers(),
    description: m.fee_by_volumetric_weight_volume_cm3_divided_by(),
    fields: [
      { name: "divisor", label: m.divisor(), kind: "int", min: 1, hint: m.volume_cm3_divisor() },
      tiers,
      fallback,
    ],
  },
]

export function findCalculator(code: string): CalcDef | undefined {
  return CALCULATOR_DEFS.find((def) => def.code === code)
}

export function calculatorLabel(code: string): string {
  return findCalculator(code)?.label ?? code
}

let nextTierId = 0
function newTierId(): string {
  nextTierId += 1
  return `tier-${nextTierId}`
}

/** A fresh empty tier row with a stable id for React keys. */
export function emptyTier(): TierForm {
  return { id: newTierId(), upTo: "", amount: "" }
}

/** A fresh argument set with neutral values; a tiered calculator starts with one empty row. */
export function emptyCalculatorArgs(def: CalcDef): CalcForm {
  const form: CalcForm = {}
  for (const field of def.fields) {
    form[field.name] = field.kind === "tiers" ? [emptyTier()] : ""
  }
  return form
}

/** Stored `calculatorArgs` → editable values; unknown keys are ignored (the mirror owns the shape). */
export function calculatorToForm(code: string, args: Record<string, unknown>): CalcForm {
  const def = findCalculator(code)
  if (!def) return {}
  const form: CalcForm = {}
  for (const field of def.fields) {
    const value = args[field.name]
    if (field.kind === "tiers") {
      form[field.name] = Array.isArray(value)
        ? value.map((tier) => {
            const row = (tier ?? {}) as { upTo?: unknown; amount?: unknown }
            return {
              id: newTierId(),
              upTo: typeof row.upTo === "number" ? String(row.upTo) : "",
              amount: typeof row.amount === "number" ? String(row.amount) : "",
            }
          })
        : []
    } else {
      form[field.name] = typeof value === "number" ? String(value) : ""
    }
  }
  return form
}

function parseIntField(
  raw: CalcValue | undefined,
  field: CalcFieldDef,
): { value?: number; error?: string } {
  const text = typeof raw === "string" ? raw.trim() : ""
  if (text === "") return field.kind === "optionalInt" ? {} : { error: "required" }
  const value = Number(text)
  if (!Number.isInteger(value) || (field.min !== undefined && value < field.min)) {
    return { error: "invalid" }
  }
  return { value }
}

function parseTiers(raw: CalcValue | undefined): { tiers?: unknown[]; error?: string } {
  const rows = Array.isArray(raw) ? raw : []
  if (rows.length === 0) return { error: m.add_at_least_one_tier() }
  const parsed: { upTo: number | null; amount: number }[] = []
  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index] as TierForm
    const amount = Number(row.amount.trim())
    // `Number("")` is 0, which would silently make the tier free.
    if (row.amount.trim() === "" || !Number.isInteger(amount) || amount < 0) {
      return { error: m.tier_amount_must_be_a_valid_amount_of({ index: index + 1 }) }
    }
    const upToText = row.upTo.trim()
    const upTo = upToText === "" ? null : Number(upToText)
    if (upTo !== null && (!Number.isInteger(upTo) || upTo < 1)) {
      return { error: m.tier_upper_bound_must_be_a_positive_whole({ index: index + 1 }) }
    }
    const previous = parsed[index - 1]
    if (previous) {
      if (previous.upTo === null) {
        return { error: m.only_the_last_tier_may_have_an_empty() }
      }
      if (upTo !== null && upTo <= previous.upTo) {
        return { error: m.tier_upper_bound_must_be_larger_than_the({ index: index + 1 }) }
      }
    }
    parsed.push({ upTo, amount })
  }
  return { tiers: parsed }
}

/**
 * One calculator's form values → the exact `calculatorArgs` object, or a readable error. Mirrors
 * `tiers.ts`: bounds increase, and an unbounded (`null`) tier may only be the last.
 */
export function parseCalculatorArgs(
  def: CalcDef,
  form: CalcForm,
): { args?: Record<string, unknown>; error?: string } {
  const args: Record<string, unknown> = {}
  for (const field of def.fields) {
    if (field.kind === "tiers") {
      const result = parseTiers(form[field.name])
      if (result.error) return { error: result.error }
      args[field.name] = result.tiers
      continue
    }
    const result = parseIntField(form[field.name], field)
    if (result.error === "required") return { error: m.is_required({ label: field.label }) }
    if (result.error === "invalid") {
      if (field.money) return { error: m.must_be_a_valid_amount({ label: field.label }) }
      return {
        error: m.must_be_a_whole_number_of_or_more({ label: field.label, min: field.min ?? 0 }),
      }
    }
    if (result.value !== undefined) args[field.name] = result.value
  }
  return { args }
}
