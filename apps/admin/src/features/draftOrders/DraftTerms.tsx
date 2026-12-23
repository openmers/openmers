import { Input, Label } from "@openmers/ui"
import { ChoiceField } from "../../components/ChoiceField"
import { NO_METHOD, type Values } from "./draftOrderForm"

/** The discount and the delivery fee the shop agreed with the customer. */
export function DraftTerms({
  values,
  currency,
  methods,
  onChange,
}: {
  values: Values
  currency: string
  methods: readonly { id: string; name: string }[]
  onChange: (patch: Partial<Values>) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <ChoiceField
        id="draft-discount"
        label="Discount"
        value={values.discountKind}
        options={[
          { value: "none", label: "No discount" },
          { value: "percent", label: "Percentage" },
          { value: "amount", label: `Amount (${currency})` },
        ]}
        disabled={false}
        onChange={(value) => onChange({ discountKind: value as Values["discountKind"] })}
      />
      {values.discountKind === "none" ? null : (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor="draft-discount-value">
              {values.discountKind === "percent" ? "Percent off" : "Amount off"}
            </Label>
            <Input
              id="draft-discount-value"
              inputMode="decimal"
              value={values.discountValue}
              onChange={(event) => onChange({ discountValue: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="draft-discount-name">Reason (shown on the order)</Label>
            <Input
              id="draft-discount-name"
              maxLength={200}
              value={values.discountName}
              onChange={(event) => onChange({ discountName: event.target.value })}
            />
          </div>
        </>
      )}
      <div className="flex flex-col gap-1 sm:col-start-1">
        <ChoiceField
          id="draft-shipping"
          label="Shipping method"
          value={values.shippingMethod}
          options={[
            { value: NO_METHOD, label: "Customer chooses" },
            ...methods.map((method) => ({ value: method.id, label: method.name })),
          ]}
          disabled={false}
          onChange={(shippingMethod) => onChange({ shippingMethod })}
        />
      </div>
      {values.shippingMethod === NO_METHOD ? null : (
        <div className="flex flex-col gap-1">
          <Label htmlFor="draft-shipping-amount">Delivery fee ({currency})</Label>
          <Input
            id="draft-shipping-amount"
            inputMode="decimal"
            placeholder="As the method charges"
            value={values.shippingAmount}
            onChange={(event) => onChange({ shippingAmount: event.target.value })}
          />
        </div>
      )}
    </div>
  )
}
