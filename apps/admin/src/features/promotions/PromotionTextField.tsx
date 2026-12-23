import { Hint, Input, Label } from "@openmers/ui"
import type { FieldErrors, PromotionFormValues } from "./promotionsForm"

export type TextField = {
  name:
    | "name"
    | "couponCode"
    | "startsAt"
    | "endsAt"
    | "priority"
    | "usageLimit"
    | "perCustomerLimit"
  label: string
  type?: string
  hint?: string
  maxLength?: number
}

/** One plain field of the promotion with its error, else its hint. */
export function PromotionTextField({
  field,
  values,
  errors,
  onChange,
}: {
  field: TextField
  values: PromotionFormValues
  errors: FieldErrors
  onChange: (values: PromotionFormValues) => void
}) {
  const error = errors[field.name]
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={field.name}>{field.label}</Label>
      <Input
        id={field.name}
        type={field.type}
        maxLength={field.maxLength}
        value={values[field.name]}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${field.name}-error` : undefined}
        onChange={(event) => onChange({ ...values, [field.name]: event.target.value })}
      />
      {error ? (
        <Hint id={`${field.name}-error`} variant="error">
          {error}
        </Hint>
      ) : null}
      {!error && field.hint ? <Hint>{field.hint}</Hint> : null}
    </div>
  )
}
