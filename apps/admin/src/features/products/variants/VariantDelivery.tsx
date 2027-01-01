import {
  Hint,
  Input,
  Label,
  QuickField,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@openmers/ui"
import { OptionIcon } from "../../../components/OptionIcon"
import { RecordListField } from "../../../components/RecordListField"
import { countryName } from "../../../lib/recordLookup"
import { m } from "../../../paraglide/messages.js"
import { DigitalFiles } from "../DigitalFiles"
import type { VariantDetail, VariantErrors, VariantFormValues } from "../variantFormState"
import { Chips, Section } from "./Section"
import { NEW_VARIANT } from "./useVariantDrafts"
import { ValueChip } from "./ValueChip"

const SIZES = [
  ["weight", m.weight()],
  ["length", m.length()],
  ["width", m.width()],
  ["height", m.height()],
] as const

/** How the variant reaches the buyer: a parcel with its weight and size, files, or a gift card. */
export function VariantDelivery({
  variant,
  values,
  errors,
  disabled,
  change,
}: {
  variant: VariantDetail
  values: VariantFormValues
  errors: VariantErrors
  disabled: boolean
  change: (patch: Partial<VariantFormValues>) => void
}) {
  const type = values.fulfillmentType
  return (
    <Section
      title={m.shipping()}
      action={
        <Select
          value={type}
          disabled={disabled}
          onValueChange={(next) =>
            change({ fulfillmentType: next as VariantFormValues["fulfillmentType"] })
          }
        >
          <QuietSelectTrigger aria-label={m.fulfillment()}>
            <SelectValue />
          </QuietSelectTrigger>
          <SelectContent align="end">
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
      }
    >
      {type === "gift_card" ? <Hint>{m.the_buyer_finds_one_code_per_piece_on()}</Hint> : null}
      {variant.fulfillmentType === "digital" &&
      !variant.giftCard &&
      variant.publicId !== NEW_VARIANT ? (
        <DigitalFiles variantId={variant.publicId} sku={variant.sku} />
      ) : null}
      {type === "physical" ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            {SIZES.map(([name, label]) => (
              <div key={name} className="flex flex-col gap-1">
                <Label htmlFor={`variant-${name}`}>{label}</Label>
                <Input
                  id={`variant-${name}`}
                  type="number"
                  min={0}
                  step={1}
                  disabled={disabled}
                  value={values[name]}
                  aria-invalid={errors[name] ? true : undefined}
                  onChange={(event) => change({ [name]: event.target.value })}
                />
                {errors[name] ? (
                  <Hint variant="error" role="alert">
                    {errors[name]}
                  </Hint>
                ) : null}
              </div>
            ))}
          </div>
          <Chips>
            <QuickField
              label={m.country_of_origin()}
              value={values.originCountry ? countryName(values.originCountry) : ""}
              disabled={disabled}
            >
              <RecordListField
                id="variant-origin"
                label={m.country_of_origin()}
                type="country"
                single
                value={values.originCountry}
                disabled={disabled}
                onChange={(originCountry) => change({ originCountry })}
              />
            </QuickField>
            <ValueChip
              id="variant-hs"
              label={m.customs_hs_code()}
              value={values.hsCode}
              error={errors.hsCode}
              disabled={disabled}
              onChange={(hsCode) => change({ hsCode })}
            />
          </Chips>
        </>
      ) : null}
    </Section>
  )
}
