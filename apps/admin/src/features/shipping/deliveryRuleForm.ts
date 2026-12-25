import { m } from "../../paraglide/messages.js"
import type { DeliveryRule } from "./useDeliverySettings"

export type RuleAction = DeliveryRule["action"]

export const ACTION_LABELS: Record<RuleAction, string> = {
  hide: m.hide_methods(),
  rename: m.rename_methods(),
  first: m.show_first(),
  last: m.show_last(),
}

export type RuleForm = {
  name: string
  action: RuleAction
  methods: string[]
  title: string
  /** Comma separated, as `RecordListField` keeps them. */
  countries: string
  collections: string
  postalCodes: string
  minOrder: string
  maxOrder: string
}

const split = (text: string) =>
  text
    .split(/[,;\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
const amount = (value: number | undefined) => (value === undefined ? "" : String(value))

export function ruleToForm(rule: DeliveryRule | undefined): RuleForm {
  const when = rule?.when ?? {}
  return {
    name: rule?.name ?? "",
    action: rule?.action ?? "hide",
    methods: rule?.methods ?? [],
    title: rule?.title ?? "",
    countries: (when.countries ?? []).join(", "),
    collections: (when.collections ?? []).join(", "),
    postalCodes: (when.postalCodes ?? []).join(", "),
    minOrder: amount(when.minOrder),
    maxOrder: amount(when.maxOrder),
  }
}

type Built = { rule: DeliveryRule } | { error: string }

/** Form text → a rule, or what is wrong with it; empty conditions are left out. */
export function formToRule(form: RuleForm, id: string, enabled: boolean): Built {
  const [name, title] = [form.name.trim(), form.title.trim()]
  if (!name) return { error: m.enter_a_name() }
  if (form.methods.length === 0) return { error: m.choose_a_shipping_method() }
  if (form.action === "rename" && !title) return { error: m.enter_the_new_name() }
  const postalCodes = split(form.postalCodes)
  if (!postalCodes.every((code) => /^[^*]{1,19}\*?$/.test(code))) {
    return { error: m.write_postal_codes_like_34122_or_341_for() }
  }
  const [minOrder, maxOrder] = [form.minOrder, form.maxOrder].map((text) =>
    text === "" ? undefined : Number(text),
  )
  if (![minOrder, maxOrder].every((value) => value === undefined || Number.isInteger(value))) {
    return { error: m.the_order_amount_is_not_valid() }
  }
  if (minOrder !== undefined && maxOrder !== undefined && minOrder > maxOrder) {
    return { error: m.the_lowest_amount_is_above_the_highest() }
  }
  const [countries, collections] = [split(form.countries), split(form.collections)]
  return {
    rule: {
      id,
      name,
      enabled,
      action: form.action,
      methods: form.methods,
      ...(form.action === "rename" ? { title } : {}),
      when: {
        ...(countries.length > 0 ? { countries } : {}),
        ...(postalCodes.length > 0 ? { postalCodes } : {}),
        ...(minOrder === undefined ? {} : { minOrder }),
        ...(maxOrder === undefined ? {} : { maxOrder }),
        ...(collections.length > 0 ? { collections } : {}),
      },
    },
  }
}
