// Describes the built-in promotion condition and action registries in `core` for the form editors.
// The contract only validates `{ code, args }` shapes; the API validates `args` against these.

import type { RecordType } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"

export type RuleFieldKind = "int" | "records" | "bool"

export type RuleFieldDef = {
  name: string
  label: string
  kind: RuleFieldKind
  optional?: boolean
  min?: number
  max?: number
  hint?: string
  /** Checked value for an optional boolean argument. */
  defaultValue?: boolean
  /** What a `records` field lists. */
  record?: RecordType
  /** How the stored integer is edited: minor units as an amount, basis points as a percentage. */
  scale?: "money" | "percent"
}

export type RuleDef = {
  code: string
  label: string
  description: string
  fields: RuleFieldDef[]
}

const productFilters: RuleFieldDef[] = [
  {
    name: "productIds",
    label: m.products(),
    record: "product",
    kind: "records",
    optional: true,
  },
  {
    name: "variantIds",
    label: m.variants(),
    record: "variant",
    kind: "records",
    optional: true,
  },
  {
    name: "collectionIds",
    label: m.collections(),
    record: "collection",
    kind: "records",
    optional: true,
  },
]

const percentField: RuleFieldDef = {
  name: "bp",
  label: m.percent(),
  kind: "int",
  min: 1,
  max: 10_000,
  scale: "percent",
}

const amountField: RuleFieldDef = {
  name: "amount",
  label: m.amount(),
  kind: "int",
  min: 1,
  scale: "money",
}

/** The product filter under other argument names, e.g. `buyProductIds`. */
const prefixed = (prefix: "buy" | "get", suffix: string): RuleFieldDef[] =>
  productFilters.map((field) => ({
    ...field,
    name: `${prefix}${field.name.charAt(0).toUpperCase()}${field.name.slice(1)}`,
    label: `${field.label} ${suffix}`,
  }))

export const CONDITION_DEFS: RuleDef[] = [
  {
    code: "minAmount",
    label: m.minimum_amount(),
    description: m.the_products_in_the_cart_cost_at_least(),
    fields: [{ ...amountField, min: 0 }, ...productFilters],
  },
  {
    code: "containsProducts",
    label: m.contains_products(),
    description: m.the_cart_contains_any_of_these_products_variants(),
    fields: [
      ...productFilters,
      { name: "minQuantity", label: m.minimum_quantity(), kind: "int", optional: true, min: 1 },
    ],
  },
  {
    code: "customerGroup",
    label: m.customer_group(),
    description: m.the_customer_is_in_at_least_one_of(),
    fields: [
      {
        name: "groupIds",
        label: m.customer_groups(),
        kind: "records",
        record: "customer group",
      },
    ],
  },
  {
    code: "company",
    label: m.company(),
    description: m.the_cart_belongs_to_one_of_the_companies(),
    fields: [
      {
        name: "companyIds",
        label: m.companies(),
        record: "company",
        kind: "records",
      },
    ],
  },
  {
    code: "customers",
    label: m.specific_customers(),
    description: m.the_buyer_is_one_of_these_customers(),
    fields: [{ name: "customerIds", label: m.customers(), kind: "records", record: "customer" }],
  },
  {
    code: "shipsTo",
    label: m.delivery_country(),
    description: m.the_order_is_delivered_to_one_of_these(),
    fields: [{ name: "countries", label: m.countries(), kind: "records", record: "country" }],
  },
  {
    code: "personalized",
    label: m.personalized_line(),
    description: m.the_cart_has_or_has_no_personalized_line(),
    fields: [
      {
        name: "required",
        label: m.require_a_personalized_line(),
        kind: "bool",
        defaultValue: true,
      },
    ],
  },
  {
    code: "firstOrder",
    label: m.first_order(),
    description: m.the_customer_has_not_ordered_before(),
    fields: [],
  },
]

export const ACTION_DEFS: RuleDef[] = [
  {
    code: "linePercent",
    label: m.percent_off_products(),
    description: m.percent_off_the_chosen_products_every_product_when(),
    fields: [...productFilters, percentField],
  },
  {
    code: "lineAmount",
    label: m.amount_off_products(),
    description: m.amount_off_each_unit_of_the_chosen_products(),
    fields: [
      ...productFilters,
      { ...amountField },
      { name: "oncePerOrder", label: m.only_once_per_order(), kind: "bool" },
    ],
  },
  {
    code: "orderAmount",
    label: m.amount_off_the_order(),
    description: m.amount_off_the_order_spread_across_its_lines(),
    fields: [{ ...amountField }],
  },
  {
    code: "shippingPercent",
    label: m.percent_off_shipping(),
    description: m.percent_off_the_shipping_fee(),
    fields: [
      { ...percentField },
      {
        ...amountField,
        name: "maxFee",
        label: m.only_for_shipping_fees_up_to(),
        optional: true,
      },
    ],
  },
  {
    code: "buyXGetY",
    label: m.buy_x_get_y(),
    description: m.for_every_set_of_products_bought_others_get(),
    fields: [
      { name: "buyQuantity", label: m.quantity_to_buy(), kind: "int", optional: true, min: 1 },
      { ...amountField, name: "buyAmount", label: m.amount_to_spend(), optional: true },
      ...prefixed("buy", m.to_buy()),
      { name: "getQuantity", label: m.quantity_they_get(), kind: "int", min: 1 },
      ...prefixed("get", m.they_get()),
      { ...percentField, optional: true },
      { ...amountField, label: m.amount_off_each(), optional: true },
      { name: "maxUses", label: m.most_uses_per_order(), kind: "int", optional: true, min: 1 },
    ],
  },
]
