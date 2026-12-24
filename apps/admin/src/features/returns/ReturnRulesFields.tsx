import { Heading, Hint, Input, Label } from "@openmers/ui"
import { MoneyField } from "../../components/ScaledInput"
import { useChannelCurrency } from "../../lib/useChannelCurrency"

export type ReturnRules = { restockingPercent: number; shippingFee: number; finalSaleTag: string }
type Values = { percent: string; shippingFee: string; tag: string }

export const toRuleValues = (rules: ReturnRules | undefined): Values => ({
  percent: String(rules?.restockingPercent ?? 0),
  shippingFee: String(rules?.shippingFee ?? 0),
  tag: rules?.finalSaleTag ?? "",
})

/** `null` while a number is not usable. */
export function fromRuleValues({ percent, shippingFee, tag }: Values): ReturnRules | null {
  const restockingPercent = Number(percent || 0)
  const fee = Number(shippingFee || 0)
  const ok =
    Number.isInteger(restockingPercent) &&
    restockingPercent >= 0 &&
    restockingPercent <= 100 &&
    Number.isSafeInteger(fee) &&
    fee >= 0
  return ok ? { restockingPercent, shippingFee: fee, finalSaleTag: tag.trim() } : null
}

/** What is kept from a refund, and the label of products that are not taken back. */
export function ReturnRulesFields({
  values,
  onChange,
}: {
  values: Values
  onChange: (values: Values) => void
}) {
  const currency = useChannelCurrency()
  const wrong = fromRuleValues({ ...values, shippingFee: "0" }) === null
  return (
    <div className="flex flex-col gap-3">
      <Heading level="h3">Fees and final sale</Heading>
      <Hint>
        Only for returns of the type "Other". A legal withdrawal always gets the full price back.
      </Hint>
      <div className="flex flex-col gap-1">
        <Label htmlFor="return-restocking">Restocking fee (%)</Label>
        <Input
          id="return-restocking"
          inputMode="numeric"
          value={values.percent}
          aria-invalid={wrong ? true : undefined}
          onChange={(event) => onChange({ ...values, percent: event.target.value })}
        />
        {wrong ? <Hint variant="error">Enter a whole number from 0 to 100.</Hint> : null}
      </div>
      <div className="flex flex-col gap-1">
        <MoneyField
          id="return-shipping-fee"
          label="Return shipping fee"
          currency={currency}
          value={values.shippingFee}
          onChange={(shippingFee) => onChange({ ...values, shippingFee })}
        />
        <Hint>Kept from orders in this currency.</Hint>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="return-final-sale">Final sale label</Label>
        <Input
          id="return-final-sale"
          maxLength={100}
          placeholder="final-sale"
          value={values.tag}
          onChange={(event) => onChange({ ...values, tag: event.target.value })}
        />
        <Hint>
          Products with this label (tag) cannot be sent back by choice. Say so in their description.
        </Hint>
      </div>
    </div>
  )
}
