import {
  Checkbox,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import type { ReactNode } from "react"
import { VariantGoodsFields } from "./VariantGoodsFields"
import type {
  TaxCategory,
  VariantErrors,
  VariantFormValues,
  VariantOption,
} from "./variantFormState"

/** Radix Select forbids empty values; this sentinel means "no option value chosen". */
const NONE = "__none__"

const numbers = [
  ["weight", "Weight"],
  ["length", "Length"],
  ["width", "Width"],
  ["height", "Height"],
  ["leadTimeDays", "Lead time (days)"],
  ["minOrderQty", "Min order qty"],
  ["orderMultiple", "Order multiple"],
  ["backorderFloor", "Backorder floor"],
] as const

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <Hint id={`${id}-error`} variant="error" role="alert">
          {error}
        </Hint>
      ) : null}
    </div>
  )
}

/** Every editable variant input; `optionValues` is shown on create only (the patch rejects it). */
export function VariantFields({
  values,
  errors,
  change,
  options,
  taxCategories,
}: {
  values: VariantFormValues
  errors: VariantErrors
  change: (patch: Partial<VariantFormValues>) => void
  options: VariantOption[]
  taxCategories: TaxCategory[]
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field id="variant-sku" label="SKU" error={errors.sku}>
          <Input
            id="variant-sku"
            value={values.sku}
            aria-invalid={errors.sku ? true : undefined}
            aria-describedby={errors.sku ? "variant-sku-error" : undefined}
            onChange={(event) => change({ sku: event.target.value })}
          />
        </Field>
        <Field id="variant-tax" label="Tax category" error={errors.taxCategoryCode}>
          <Select
            value={values.taxCategoryCode}
            onValueChange={(taxCategoryCode) => change({ taxCategoryCode })}
          >
            <SelectTrigger
              id="variant-tax"
              aria-invalid={errors.taxCategoryCode ? true : undefined}
              aria-describedby={errors.taxCategoryCode ? "variant-tax-error" : undefined}
            >
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              {taxCategories.map((category) => (
                <SelectItem key={category.code} value={category.code}>
                  {category.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="variant-fulfillment" label="Fulfillment">
          <Select
            value={values.fulfillmentType}
            onValueChange={(next) =>
              change({ fulfillmentType: next as VariantFormValues["fulfillmentType"] })
            }
          >
            <SelectTrigger id="variant-fulfillment">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="physical">Physical</SelectItem>
              <SelectItem value="digital">Digital</SelectItem>
              <SelectItem value="gift_card">Gift card</SelectItem>
            </SelectContent>
          </Select>
          {values.fulfillmentType === "gift_card" ? (
            <Hint>
              The buyer finds one code per piece on the paid order, worth what they paid. Tax is due
              when the card is spent, not on the card.
            </Hint>
          ) : null}
        </Field>
        <Field id="variant-barcode" label="Barcode" error={errors.barcode}>
          <Input
            id="variant-barcode"
            value={values.barcode}
            aria-invalid={errors.barcode ? true : undefined}
            aria-describedby={errors.barcode ? "variant-barcode-error" : undefined}
            onChange={(event) => change({ barcode: event.target.value })}
          />
        </Field>
        {numbers.map(([name, label]) => (
          <Field key={name} id={`variant-${name}`} label={label} error={errors[name]}>
            <Input
              id={`variant-${name}`}
              type="number"
              min={name === "backorderFloor" ? undefined : 0}
              max={name === "backorderFloor" ? 0 : undefined}
              step={1}
              value={values[name]}
              aria-invalid={errors[name] ? true : undefined}
              aria-describedby={errors[name] ? `variant-${name}-error` : undefined}
              onChange={(event) => change({ [name]: event.target.value })}
            />
          </Field>
        ))}
      </div>
      <div className="flex flex-wrap gap-6">
        <div className="flex items-center gap-2">
          <Checkbox
            id="variant-track"
            checked={values.trackInventory && values.fulfillmentType !== "gift_card"}
            disabled={values.fulfillmentType === "gift_card"}
            onCheckedChange={(trackInventory) => change({ trackInventory })}
          />
          <Label htmlFor="variant-track">Track inventory</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="variant-backorder"
            checked={values.allowBackorder}
            onCheckedChange={(allowBackorder) => change({ allowBackorder })}
          />
          <Label htmlFor="variant-backorder">Allow backorder</Label>
        </div>
      </div>
      <VariantGoodsFields values={values} errors={errors} change={change} />
      {options.map((option) => (
        <Field key={option.code} id={`variant-option-${option.code}`} label={option.name}>
          <Select
            value={values.optionValues[option.code] || NONE}
            onValueChange={(value) =>
              change({
                optionValues: {
                  ...values.optionValues,
                  [option.code]: value === NONE ? "" : value,
                },
              })
            }
          >
            <SelectTrigger id={`variant-option-${option.code}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Not set</SelectItem>
              {option.values.map((value) => (
                <SelectItem key={value.code} value={value.code}>
                  {value.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ))}
    </div>
  )
}
