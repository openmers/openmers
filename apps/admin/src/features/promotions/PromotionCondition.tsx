import { Container, Heading, Hint } from "@openmers/ui"
import type { ReactNode } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { m } from "../../paraglide/messages.js"
import { audienceOf, chooseRule, type PromotionKind } from "./promotionKinds"
import type { PromotionFormValues } from "./promotionsForm"
import { CONDITION_DEFS, findDef } from "./promotionsRules"
import { RuleFields } from "./RuleFields"
import { MINIMUM } from "./ruleGroups"

const NONE = "none"

const EVERYBODY = [
  { value: NONE, label: m.everyone() },
  { value: "customerGroup", label: m.customer_groups() },
  { value: "customers", label: m.specific_customers() },
  { value: "company", label: m.companies() },
  { value: "firstOrder", label: m.first_order_only() },
  { value: "shipsTo", label: m.buyers_in_some_countries() },
]
export function audienceChoice(kind: PromotionKind) {
  const codes = audienceOf(kind)
  const options = EVERYBODY.filter(({ value }) => value === NONE || codes.includes(value))
  return { title: m.who_can_use_it(), codes, options }
}
export const minimumChoice = {
  title: m.minimum_purchase(),
  codes: MINIMUM,
  options: [
    { value: NONE, label: m.no_minimum() },
    { value: "minAmount", label: m.minimum_amount() },
    { value: "containsProducts", label: m.minimum_number_of_items() },
  ],
}

/** One optional condition, chosen from a few; its own fields follow the choice. */
export function PromotionCondition({
  choice: { title, codes, options },
  values,
  disabled,
  error,
  children,
  onChange,
}: {
  choice: typeof minimumChoice
  values: PromotionFormValues
  disabled: boolean
  error?: string
  /** More to say about the chosen condition. */
  children?: ReactNode
  onChange: (values: PromotionFormValues) => void
}) {
  const rule = values.conditions.find(({ code }) => codes.includes(code))
  const def = rule && findDef(CONDITION_DEFS, rule.code)
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{title}</Heading>
      <ChoiceField
        id={codes.join("-")}
        label={title}
        value={rule?.code ?? NONE}
        options={options}
        disabled={disabled}
        onChange={(code) =>
          onChange({
            ...values,
            conditions: chooseRule(values.conditions, codes, code === NONE ? null : code),
          })
        }
      />
      {rule && def ? (
        <RuleFields
          def={def}
          rule={rule}
          only={rule.code === "containsProducts" ? ["minQuantity"] : undefined}
          disabled={disabled}
          onChange={(next) =>
            onChange({
              ...values,
              conditions: values.conditions.map((item) => (item.id === next.id ? next : item)),
            })
          }
        />
      ) : null}
      {rule ? children : null}
      {rule?.code === "shipsTo" ? (
        <Hint>{m.applies_once_the_delivery_address_is_known()}</Hint>
      ) : null}
      {error ? (
        <Hint variant="error" aria-live="polite" data-error>
          {error}
        </Hint>
      ) : null}
    </Container>
  )
}
