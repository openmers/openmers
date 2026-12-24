import { Checkbox, Container, Heading, Hint, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { DiscountKind, PromotionFormValues } from "./promotionsForm"

export const DISCOUNT_KINDS: { kind: DiscountKind; label: string }[] = [
  { kind: "product", label: m.product_discounts() },
  { kind: "order", label: m.order_discounts() },
  { kind: "shipping", label: m.shipping_discounts() },
]

/** The kinds ticked in the form; promotions stored before the choice had one switch for all. */
export const combinedKinds = (values: PromotionFormValues): DiscountKind[] =>
  values.combinesWith ?? (values.stackable ? DISCOUNT_KINDS.map(({ kind }) => kind) : [])

/** Which other discounts it can be used together with. */
export function PromotionCombinations({
  values,
  disabled,
  onChange,
}: {
  values: PromotionFormValues
  disabled: boolean
  onChange: (values: PromotionFormValues) => void
}) {
  const chosen = combinedKinds(values)
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.combinations()}</Heading>
      <Hint>{m.can_be_used_together_with_these_the_other()}</Hint>
      {DISCOUNT_KINDS.map(({ kind, label }) => (
        <div key={kind} className="flex items-center gap-2">
          <Checkbox
            id={`combine-${kind}`}
            checked={chosen.includes(kind)}
            disabled={disabled}
            onCheckedChange={(checked) =>
              onChange({
                ...values,
                combinesWith: checked ? [...chosen, kind] : chosen.filter((item) => item !== kind),
              })
            }
          />
          <Label htmlFor={`combine-${kind}`}>{label}</Label>
        </div>
      ))}
    </Container>
  )
}
