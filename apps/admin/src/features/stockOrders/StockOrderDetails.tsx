import { Input, Label, Textarea } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { Details } from "./stockOrderForm"

const FIELDS = [
  { key: "reference", label: m.reference(), type: "text" },
  { key: "expected", label: m.expected_on(), type: "date" },
  { key: "carrier", label: m.carrier(), type: "text" },
  { key: "trackingNumber", label: m.tracking_number(), type: "text" },
] as const

/** Reference, expected day, tracking and note of a transfer or purchase order. */
export function StockOrderDetails({
  values,
  disabled,
  onChange,
}: {
  values: Details
  disabled: boolean
  onChange: (values: Details) => void
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS.map(({ key, label, type }) => (
        <div key={key} className="flex flex-col gap-1">
          <Label htmlFor={`stock-order-${key}`}>{label}</Label>
          <Input
            id={`stock-order-${key}`}
            type={type}
            maxLength={200}
            value={values[key]}
            disabled={disabled}
            onChange={(event) => onChange({ ...values, [key]: event.target.value })}
          />
        </div>
      ))}
      <div className="flex flex-col gap-1 sm:col-span-2">
        <Label htmlFor="stock-order-note">{m.note()}</Label>
        <Textarea
          id="stock-order-note"
          maxLength={1000}
          value={values.note}
          disabled={disabled}
          onChange={(event) => onChange({ ...values, note: event.target.value })}
        />
      </div>
    </div>
  )
}
