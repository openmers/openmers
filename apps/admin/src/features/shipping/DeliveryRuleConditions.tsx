import { Hint, Label, Textarea } from "@openmers/ui"
import { RecordListField } from "../../components/RecordListField"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import type { RuleForm } from "./deliveryRuleForm"

/** When the rule applies: every condition that is filled in has to hold. */
export function DeliveryRuleConditions({
  form,
  disabled,
  onChange,
}: {
  form: RuleForm
  disabled: boolean
  onChange: (part: Partial<RuleForm>) => void
}) {
  const currency = useChannelCurrency()
  return (
    <div className="flex max-w-lg flex-col gap-4">
      <Hint>{m.conditions_hint()}</Hint>
      <RecordListField
        id="rule-countries"
        label={m.countries()}
        type="country"
        value={form.countries}
        disabled={disabled}
        onChange={(countries) => onChange({ countries })}
      />
      <div className="flex flex-col gap-1">
        <Label htmlFor="rule-postal-codes">{m.postal_codes()}</Label>
        <Textarea
          id="rule-postal-codes"
          rows={2}
          value={form.postalCodes}
          onChange={(event) => onChange({ postalCodes: event.target.value })}
        />
        <Hint>{m.postal_codes_hint()}</Hint>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <MoneyField
            id="rule-min"
            label={m.order_from()}
            currency={currency}
            value={form.minOrder}
            onChange={(minOrder) => onChange({ minOrder })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <MoneyField
            id="rule-max"
            label={m.order_up_to()}
            currency={currency}
            value={form.maxOrder}
            onChange={(maxOrder) => onChange({ maxOrder })}
          />
        </div>
      </div>
      <RecordListField
        id="rule-collections"
        label={m.cart_has_a_product_of()}
        type="collection"
        value={form.collections}
        disabled={disabled}
        onChange={(collections) => onChange({ collections })}
      />
    </div>
  )
}
