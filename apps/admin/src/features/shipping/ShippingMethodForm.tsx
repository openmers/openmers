import { Alert, Button, Container, Hint, Input, Label } from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { ShippingCalculatorEditor } from "./ShippingCalculatorEditor"
import { FieldError, SelectField } from "./ShippingFormFields"
import { ShippingLimitsFields } from "./ShippingLimitsFields"
import type { FieldErrors, ShippingFormValues } from "./shippingForm"

export type ZoneOption = { id: string; name: string }
export type TaxOption = { code: string; name: string }
export type PickupOption = { publicId: string; name: string }

/** Controlled shipping method fields; the caller validates with the mirrored schemas. */
export function ShippingMethodForm({
  mode,
  values,
  errors,
  canSave,
  pending,
  onChange,
  onSubmit,
  zones,
  taxCategories,
  pickupLocations,
  channels,
  children,
}: {
  mode: "create" | "edit"
  values: ShippingFormValues
  errors: FieldErrors
  canSave: boolean
  pending: boolean
  onChange: (values: ShippingFormValues) => void
  onSubmit: () => void
  /** `undefined` when the admin cannot list zones/tax categories/pickup locations. */
  zones?: ZoneOption[]
  taxCategories?: TaxOption[]
  pickupLocations?: PickupOption[]
  channels?: (ChannelOption & { currencies: string[] })[]
  children?: ReactNode
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  const nameError = errors.name
  const zoneError = errors.zoneId
  const taxError = errors.taxCategoryCode
  const pickupError = errors.pickupLocationId

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <fieldset className="flex flex-col gap-3" disabled={!canSave}>
          <div className="flex flex-col gap-1">
            <Label htmlFor="name">Name</Label>
            <Input
              id="name"
              value={values.name}
              aria-invalid={nameError ? true : undefined}
              aria-describedby={nameError ? "name-error" : undefined}
              onChange={(event) => onChange({ ...values, name: event.target.value })}
            />
            {nameError ? <FieldError name="name" errors={errors} /> : null}
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="description">Note for shoppers</Label>
            <Input
              id="description"
              maxLength={500}
              placeholder="2–4 working days"
              value={values.description}
              onChange={(event) => onChange({ ...values, description: event.target.value })}
            />
            <Hint>Shown under the name at checkout, e.g. delivery time or pickup hours.</Hint>
          </div>

          {zones ? (
            <SelectField
              id="zoneId"
              label="Zone"
              value={values.zoneId}
              placeholder="Everywhere"
              disabled={!canSave}
              optionalLabel="Everywhere"
              options={zones.map((zone) => ({ value: zone.id, label: zone.name }))}
              error={zoneError}
              onChange={(zoneId) => onChange({ ...values, zoneId })}
            />
          ) : (
            <div className="flex flex-col gap-1">
              <Label htmlFor="zoneId">Zone ID</Label>
              <Input
                id="zoneId"
                value={values.zoneId}
                aria-invalid={zoneError ? true : undefined}
                aria-describedby={zoneError ? "zoneId-error" : undefined}
                onChange={(event) => onChange({ ...values, zoneId: event.target.value })}
              />
              {zoneError ? (
                <FieldError name="zoneId" errors={errors} />
              ) : (
                <Hint>Empty means everywhere.</Hint>
              )}
            </div>
          )}

          {taxCategories ? (
            <SelectField
              id="taxCategoryCode"
              label="Tax category"
              value={values.taxCategoryCode}
              placeholder="Select a tax category"
              disabled={!canSave}
              options={taxCategories.map((category) => ({
                value: category.code,
                label: category.name,
              }))}
              error={taxError}
              onChange={(taxCategoryCode) => onChange({ ...values, taxCategoryCode })}
            />
          ) : (
            <div className="flex flex-col gap-1">
              <Label htmlFor="taxCategoryCode">Tax category code</Label>
              <Input
                id="taxCategoryCode"
                value={values.taxCategoryCode}
                aria-invalid={taxError ? true : undefined}
                aria-describedby={taxError ? "taxCategoryCode-error" : undefined}
                onChange={(event) => onChange({ ...values, taxCategoryCode: event.target.value })}
              />
              <FieldError name="taxCategoryCode" errors={errors} />
            </div>
          )}

          {pickupLocations ? (
            <SelectField
              id="pickupLocationId"
              label="Pickup location"
              value={values.pickupLocationId}
              placeholder="Select a pickup location"
              disabled={!canSave}
              optionalLabel="Not pickup"
              options={pickupLocations.map((location) => ({
                value: location.publicId,
                label: location.name,
              }))}
              error={pickupError}
              onChange={(pickupLocationId) => onChange({ ...values, pickupLocationId })}
            />
          ) : (
            <div className="flex flex-col gap-1">
              <Label htmlFor="pickupLocationId">Pickup location ID</Label>
              <Input
                id="pickupLocationId"
                value={values.pickupLocationId}
                aria-invalid={pickupError ? true : undefined}
                aria-describedby={pickupError ? "pickupLocationId-error" : undefined}
                onChange={(event) => onChange({ ...values, pickupLocationId: event.target.value })}
              />
              {pickupError ? (
                <FieldError name="pickupLocationId" errors={errors} />
              ) : (
                <Hint>Empty means not a pickup method.</Hint>
              )}
            </div>
          )}
        </fieldset>

        <ShippingCalculatorEditor
          code={values.calculatorCode}
          form={values.calculator}
          disabled={!canSave}
          error={errors.calculator}
          currencyForms={values.currencyCalculators}
          currencies={[...new Set(channels?.flatMap((channel) => channel.currencies) ?? [])].sort()}
          onChange={(calculatorCode, calculator) => {
            // Another calculator takes other arguments, so the old fee sets cannot be kept.
            const same = calculatorCode === values.calculatorCode
            const currencyCalculators = same ? values.currencyCalculators : {}
            onChange({ ...values, calculatorCode, calculator, currencyCalculators })
          }}
          onCurrencyFormsChange={(currencyCalculators) =>
            onChange({ ...values, currencyCalculators })
          }
        />

        <ShippingLimitsFields
          values={values}
          error={errors.limits}
          disabled={!canSave}
          onChange={onChange}
        />

        {channels ? (
          <ChannelsField
            channels={channels}
            value={values.channelIds}
            noun="shipping method"
            disabled={!canSave}
            error={errors.channelIds}
            onChange={(channelIds) => onChange({ ...values, channelIds })}
          />
        ) : null}

        <div className="flex items-center justify-end gap-2">
          {children}
          {canSave ? (
            <Button type="submit" isLoading={pending}>
              {mode === "create" ? "Create" : "Save"}
            </Button>
          ) : null}
        </div>
      </form>
    </Container>
  )
}
