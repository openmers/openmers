import { Container, Hint, Input, Label } from "@openmers/ui"
import { MoneyField } from "../../components/ScaledInput"
import { SettingsSection } from "../../components/SettingsPage"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"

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
    <SettingsSection
      title={m.fees_and_final_sale()}
      hint={m.only_for_returns_of_the_type_other_a()}
    >
      <Container className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Label htmlFor="return-restocking">{m.restocking_fee()}</Label>
          <Input
            id="return-restocking"
            inputMode="numeric"
            value={values.percent}
            aria-invalid={wrong ? true : undefined}
            onChange={(event) => onChange({ ...values, percent: event.target.value })}
          />
          {wrong ? <Hint variant="error">{m.enter_a_whole_number_from_0_to_100()}</Hint> : null}
        </div>
        <div className="flex flex-col gap-1">
          <MoneyField
            id="return-shipping-fee"
            label={m.return_shipping_fee()}
            currency={currency}
            value={values.shippingFee}
            onChange={(shippingFee) => onChange({ ...values, shippingFee })}
          />
          <Hint>{m.kept_from_orders_in_this_currency()}</Hint>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="return-final-sale">{m.final_sale_label()}</Label>
          <Input
            id="return-final-sale"
            maxLength={100}
            placeholder="final-sale"
            value={values.tag}
            onChange={(event) => onChange({ ...values, tag: event.target.value })}
          />
          <Hint>{m.products_with_this_label_tag_cannot_be_sent()}</Hint>
        </div>
      </Container>
    </SettingsSection>
  )
}
