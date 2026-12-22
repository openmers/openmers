// Describes the built-in promotion condition and action registries in `core` for the form editors.
// The contract only validates `{ code, args }` shapes; the API validates `args` against these.

import type { RecordType } from "../../lib/recordLookup"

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
    label: "Products",
    record: "product",
    kind: "records",
    optional: true,
  },
  {
    name: "variantIds",
    label: "Variants",
    record: "variant",
    kind: "records",
    optional: true,
  },
  {
    name: "collectionIds",
    label: "Collections",
    record: "collection",
    kind: "records",
    optional: true,
  },
]

const percentField: RuleFieldDef = {
  name: "bp",
  label: "Percent",
  kind: "int",
  min: 1,
  max: 10_000,
  scale: "percent",
}

const amountField: RuleFieldDef = {
  name: "amount",
  label: "Amount",
  kind: "int",
  min: 1,
  scale: "money",
}

export const CONDITION_DEFS: RuleDef[] = [
  {
    code: "minAmount",
    label: "Minimum amount",
    description: "The products in the cart cost at least this amount.",
    fields: [{ ...amountField, min: 0 }],
  },
  {
    code: "containsProducts",
    label: "Contains products",
    description: "The cart contains any of these products, variants or collections.",
    fields: [
      ...productFilters,
      { name: "minQuantity", label: "Minimum quantity", kind: "int", optional: true, min: 1 },
    ],
  },
  {
    code: "customerGroup",
    label: "Customer group",
    description: "The customer is in at least one of the groups.",
    fields: [
      { name: "groupIds", label: "Customer groups", kind: "records", record: "customer group" },
    ],
  },
  {
    code: "company",
    label: "Company",
    description: "The cart belongs to one of the companies.",
    fields: [
      {
        name: "companyIds",
        label: "Companies",
        record: "company",
        kind: "records",
      },
    ],
  },
  {
    code: "personalized",
    label: "Personalized line",
    description: "The cart has, or has no, personalized line.",
    fields: [
      { name: "required", label: "Require a personalized line", kind: "bool", defaultValue: true },
    ],
  },
  {
    code: "firstOrder",
    label: "First order",
    description: "The customer has not ordered before.",
    fields: [],
  },
]

export const ACTION_DEFS: RuleDef[] = [
  {
    code: "linePercent",
    label: "Percent off products",
    description: "Percent off the chosen products; every product when none is chosen.",
    fields: [...productFilters, percentField],
  },
  {
    code: "lineAmount",
    label: "Amount off products",
    description: "Amount off each unit of the chosen products; every product when none is chosen.",
    fields: [...productFilters, { ...amountField }],
  },
  {
    code: "orderAmount",
    label: "Amount off the order",
    description: "Amount off the order, spread across its lines.",
    fields: [{ ...amountField }],
  },
  {
    code: "shippingPercent",
    label: "Percent off shipping",
    description: "Percent off the shipping fee.",
    fields: [{ ...percentField }],
  },
]
