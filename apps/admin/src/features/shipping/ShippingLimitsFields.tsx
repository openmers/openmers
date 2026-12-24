import { Heading, Hint, Label, Textarea } from "@openmers/ui"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import type { ShippingFormValues } from "./shippingForm"

/** Who the method is for: some postal codes, orders above an amount. */
export function ShippingLimitsFields({
  values,
  error,
  disabled,
  onChange,
}: {
  values: ShippingFormValues
  error?: string
  disabled: boolean
  onChange: (values: ShippingFormValues) => void
}) {
  const currency = useChannelCurrency()
  return (
    <fieldset className="flex flex-col gap-3" disabled={disabled}>
      <Heading level="h3">{m.limits()}</Heading>
      <div className="flex flex-col gap-1">
        <Label htmlFor="postalCodes">{m.only_these_postal_codes()}</Label>
        <Textarea
          id="postalCodes"
          rows={2}
          value={values.postalCodes}
          aria-invalid={error ? true : undefined}
          onChange={(event) => onChange({ ...values, postalCodes: event.target.value })}
        />
        <Hint>{m.for_local_delivery_separate_with_commas_341_means()}</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <MoneyField
          id="minOrder"
          label={m.least_order_amount()}
          currency={currency}
          disabled={disabled}
          value={values.minOrder}
          onChange={(minOrder) => onChange({ ...values, minOrder })}
        />
      </div>
      {error ? (
        <Hint variant="error" role="alert">
          {error}
        </Hint>
      ) : null}
    </fieldset>
  )
}
