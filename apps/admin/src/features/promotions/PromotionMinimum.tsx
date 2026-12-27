import { ChoiceField } from "../../components/ChoiceField"
import { m } from "../../paraglide/messages.js"
import { minimumChoice, PromotionCondition } from "./PromotionCondition"
import type { PromotionKind } from "./promotionKinds"
import type { PromotionFormValues } from "./promotionsForm"

const COUNTED = [
  { value: "chosen", label: m.only_the_products_the_discount_is_for() },
  { value: "cart", label: m.everything_in_the_cart() },
]

/** What has to be in the cart first; a discount on products can count those products alone. */
export function PromotionMinimum({
  kind,
  values,
  disabled,
  onChange,
}: {
  kind: PromotionKind
  values: PromotionFormValues
  disabled: boolean
  onChange: (values: PromotionFormValues) => void
}) {
  return (
    <PromotionCondition
      values={values}
      disabled={disabled}
      onChange={onChange}
      choice={minimumChoice}
    >
      {kind === "products" ? (
        <ChoiceField
          id="minimum-of"
          label={m.what_counts()}
          value={values.minimumOf}
          options={COUNTED}
          disabled={disabled}
          onChange={(next) =>
            onChange({ ...values, minimumOf: next === "cart" ? "cart" : "chosen" })
          }
        />
      ) : null}
    </PromotionCondition>
  )
}
