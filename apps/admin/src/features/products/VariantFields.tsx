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
import { OptionIcon } from "../../components/OptionIcon"
import { m } from "../../paraglide/messages.js"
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
  ["weight", m.weight()],
  ["length", m.length()],
  ["width", m.width()],
  ["height", m.height()],
  ["leadTimeDays", m.lead_time_days()],
  ["minOrderQty", m.min_order_qty()],
  ["orderMultiple", m.order_multiple()],
  ["backorderFloor", m.backorder_floor()],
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
        <Field id="variant-sku" label={m.sku()} error={errors.sku}>
          <Input
            id="variant-sku"
            value={values.sku}
            aria-invalid={errors.sku ? true : undefined}
            aria-describedby={errors.sku ? "variant-sku-error" : undefined}
            onChange={(event) => change({ sku: event.target.value })}
          />
        </Field>
        <Field id="variant-tax" label={m.tax_category()} error={errors.taxCategoryCode}>
          <Select
            value={values.taxCategoryCode}
            onValueChange={(taxCategoryCode) => change({ taxCategoryCode })}
          >
            <SelectTrigger
              id="variant-tax"
              aria-invalid={errors.taxCategoryCode ? true : undefined}
              aria-describedby={errors.taxCategoryCode ? "variant-tax-error" : undefined}
            >
              <SelectValue placeholder={m.select_2()} />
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
        <Field id="variant-fulfillment" label={m.fulfillment()}>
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
              <SelectItem value="physical">
                <OptionIcon of="physical" />
                {m.physical()}
              </SelectItem>
              <SelectItem value="digital">
                <OptionIcon of="digital" />
                {m.digital()}
              </SelectItem>
              <SelectItem value="gift_card">
                <OptionIcon of="gift_card" />
                {m.gift_card()}
              </SelectItem>
            </SelectContent>
          </Select>
          {values.fulfillmentType === "gift_card" ? (
            <Hint>{m.the_buyer_finds_one_code_per_piece_on()}</Hint>
          ) : null}
        </Field>
        <Field id="variant-barcode" label={m.barcode()} error={errors.barcode}>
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
          <Label htmlFor="variant-track">{m.track_inventory()}</Label>
        </div>
        <div className="flex items-center gap-2">
          <Checkbox
            id="variant-backorder"
            checked={values.allowBackorder}
            onCheckedChange={(allowBackorder) => change({ allowBackorder })}
          />
          <Label htmlFor="variant-backorder">{m.allow_backorder()}</Label>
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
              <SelectItem value={NONE}>{m.not_set()}</SelectItem>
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
