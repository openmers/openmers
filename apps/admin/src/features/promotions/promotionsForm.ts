import type { ContractClient, contract } from "@openmers/contract"
import { m } from "../../paraglide/messages.js"
import {
  ACTION_DEFS,
  CONDITION_DEFS,
  parseRules,
  type RuleForm,
  ruleToForm,
} from "./promotionsRules"
import { FILTERS, MINIMUM } from "./ruleGroups"

type Client = ContractClient<typeof contract>
export type PromotionDetail = Awaited<ReturnType<Client["admin"]["promotions"]["get"]>>
export type PromotionListItem = Awaited<
  ReturnType<Client["admin"]["promotions"]["list"]>
>["items"][number]
export type CreateInput = Parameters<Client["admin"]["promotions"]["create"]>[0]
export type UpdateInput = Parameters<Client["admin"]["promotions"]["update"]>[0]

export type DiscountKind = NonNullable<PromotionDetail["combinesWith"]>[number]

/** With one code, with one-time codes, or by itself. */
export type PromotionMethod = "code" | "codes" | "automatic"

export type PromotionFormValues = {
  method: PromotionMethod
  name: string
  couponCode: string
  startsAt: string
  endsAt: string
  priority: string
  usageLimit: string
  perCustomerLimit: string
  enabled: boolean
  /** Kinds of discounts it goes together with; null = stored before the choice, `stackable` decides. */
  combinesWith: DiscountKind[] | null
  stackable: boolean
  applyToContract: boolean
  tags: string[]
  /** What the minimum of a discount on products counts (`withMinimum`). */
  minimumOf: "chosen" | "cart"
  conditions: RuleForm[]
  actions: RuleForm[]
  channelIds: string[]
}
export type PromotionField = keyof PromotionFormValues
export type FieldErrors = Partial<Record<PromotionField | "form", string>>

export const emptyPromotion: PromotionFormValues = {
  method: "code",
  name: "",
  couponCode: "",
  startsAt: "",
  endsAt: "",
  priority: "0",
  usageLimit: "",
  perCustomerLimit: "",
  enabled: true,
  combinesWith: [],
  stackable: false,
  applyToContract: false,
  tags: [],
  minimumOf: "chosen",
  conditions: [],
  actions: [],
  channelIds: [],
}

/** Epoch ms → the local `datetime-local` value; empty when unset. */
export function toLocalInput(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return ""
  const date = new Date(ms)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/** `datetime-local` → epoch ms; NaN on a broken value so contract validation reports the field. */
function fromLocalInput(value: string): number | null {
  if (value.trim() === "") return null
  const ms = new Date(value).getTime()
  return Number.isNaN(ms) ? Number.NaN : ms
}

const orNull = (value: string) => (value.trim() === "" ? null : value.trim())

function parsePriority(value: string): number {
  const text = value.trim()
  if (text === "") return Number.NaN
  const parsed = Number(text)
  return Number.isInteger(parsed) ? parsed : Number.NaN
}

function nullableInt(value: string): number | null {
  const text = value.trim()
  if (text === "") return null
  const parsed = Number(text)
  return Number.isInteger(parsed) ? parsed : Number.NaN
}

export function toValues(promotion: PromotionDetail): PromotionFormValues {
  const minimum = promotion.conditions.find(({ code }) => MINIMUM.includes(code))
  const wholeCart = minimum && !FILTERS.some((name) => minimum.args[name])
  return {
    method: promotion.uniqueCodes ? "codes" : promotion.couponCode ? "code" : "automatic",
    minimumOf: wholeCart ? "cart" : "chosen",
    tags: [...promotion.tags],
    name: promotion.name,
    couponCode: promotion.couponCode ?? "",
    startsAt: toLocalInput(promotion.startsAt),
    endsAt: toLocalInput(promotion.endsAt),
    priority: String(promotion.priority),
    usageLimit: promotion.usageLimit === null ? "" : String(promotion.usageLimit),
    perCustomerLimit: promotion.perCustomerLimit === null ? "" : String(promotion.perCustomerLimit),
    enabled: promotion.enabled,
    combinesWith: promotion.combinesWith,
    stackable: promotion.stackable,
    applyToContract: promotion.applyToContract,
    conditions: promotion.conditions.map((rule) =>
      ruleToForm(rule.code, rule.args, CONDITION_DEFS),
    ),
    actions: promotion.actions.map((rule) => ruleToForm(rule.code, rule.args, ACTION_DEFS)),
    channelIds: [...promotion.channelIds],
  }
}

type Patch = {
  name: string
  startsAt: number | null
  endsAt: number | null
  enabled: boolean
  priority: number
  couponCode: string | null
  usageLimit: number | null
  perCustomerLimit: number | null
  conditions: { code: string; args: Record<string, unknown> }[]
  actions: { code: string; args: Record<string, unknown> }[]
  combinesWith: DiscountKind[] | null
  stackable: boolean
  applyToContract: boolean
  tags: string[]
}

/** A code is enough of a name; only the shop sees the name of a promotion with one. */
const nameOf = ({ method, name, couponCode }: PromotionFormValues) =>
  name.trim() || (method === "code" ? couponCode.trim() : "")

function checkLimit(raw: string, key: "usageLimit" | "perCustomerLimit", errors: FieldErrors) {
  if (raw.trim() === "") return
  const value = Number(raw)
  if (!Number.isInteger(value) || value < 0) {
    errors[key] = m.enter_a_whole_number_of_0_or_more()
  }
}

function checkDate(raw: string, key: "startsAt" | "endsAt", errors: FieldErrors) {
  if (raw.trim() === "") return
  if (Number.isNaN(fromLocalInput(raw))) errors[key] = m.enter_a_valid_date_and_time()
}

/**
 * Mirrors the contract's `promotionCreateInputSchema`/`promotionUpdateInputSchema` rules locally.
 * The contract package does not re-export the promotion schemas, and the API still validates.
 */
function validateValues(
  values: PromotionFormValues,
  conditions: ReturnType<typeof parseRules>,
  actions: ReturnType<typeof parseRules>,
  errors: FieldErrors,
) {
  const name = nameOf(values)
  if (values.method === "code" && !values.couponCode.trim()) errors.couponCode = m.enter_a_code()
  if (name === "") errors.name = m.name_is_required()
  else if (name.length > 200) errors.name = m.name_must_be_at_most_200_characters()
  if (values.couponCode.trim().length > 100) {
    errors.couponCode = m.coupon_code_must_be_at_most_100_characters()
  }
  checkDate(values.startsAt, "startsAt", errors)
  checkDate(values.endsAt, "endsAt", errors)
  if (values.priority.trim() === "") errors.priority = m.priority_is_required()
  else if (Number.isNaN(parsePriority(values.priority))) {
    errors.priority = m.priority_must_be_a_whole_number()
  }
  checkLimit(values.usageLimit, "usageLimit", errors)
  checkLimit(values.perCustomerLimit, "perCustomerLimit", errors)
  if (conditions.errors.length > 0) errors.conditions = conditions.errors[0]
  if (actions.errors.length > 0) errors.actions = actions.errors[0]
  if (values.conditions.length > 50) errors.conditions = m.at_most_50_conditions()
  if (values.actions.length === 0) errors.actions = m.add_at_least_one_action_what_the_buyer()
  if (values.actions.length > 50) errors.actions = m.at_most_50_actions()
}

function toPatch(
  values: PromotionFormValues,
  conditions: ReturnType<typeof parseRules>["rules"],
  actions: ReturnType<typeof parseRules>["rules"],
): Patch {
  const priority = parsePriority(values.priority)
  return {
    name: nameOf(values),
    startsAt: fromLocalInput(values.startsAt),
    endsAt: fromLocalInput(values.endsAt),
    enabled: values.enabled,
    priority: Number.isNaN(priority) ? 0 : priority,
    couponCode: values.method === "automatic" ? null : orNull(values.couponCode),
    usageLimit: nullableInt(values.usageLimit),
    perCustomerLimit: nullableInt(values.perCustomerLimit),
    conditions,
    actions,
    combinesWith: values.combinesWith,
    stackable: values.stackable,
    applyToContract: values.applyToContract,
    tags: values.tags,
  }
}

/** Builds and validates a create payload; errors are keyed to form fields. */
export function buildCreate(values: PromotionFormValues): {
  input: CreateInput
  errors: FieldErrors
} {
  const errors: FieldErrors = {}
  const conditions = parseRules(values.conditions, CONDITION_DEFS)
  const actions = parseRules(values.actions, ACTION_DEFS)
  validateValues(values, conditions, actions, errors)
  const input: CreateInput = {
    ...toPatch(values, conditions.rules, actions.rules),
    name: nameOf(values),
    ...(values.method === "codes" ? { uniqueCodes: true } : {}),
  }
  return { input, errors }
}

/** Builds and validates an update payload against the version the user loaded. */
export function buildUpdate(
  base: PromotionDetail,
  values: PromotionFormValues,
): { input: UpdateInput; errors: FieldErrors } {
  const errors: FieldErrors = {}
  const conditions = parseRules(values.conditions, CONDITION_DEFS)
  const actions = parseRules(values.actions, ACTION_DEFS)
  validateValues(values, conditions, actions, errors)
  const input: UpdateInput = {
    publicId: base.publicId,
    version: base.version,
    patch: toPatch(values, conditions.rules, actions.rules),
  }
  return { input, errors }
}

export { sameChannels } from "../channels/channelIds"
