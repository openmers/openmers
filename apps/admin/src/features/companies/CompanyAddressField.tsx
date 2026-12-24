import { Input, Label } from "@openmers/ui"
import type { ReactNode } from "react"
import { m } from "../../paraglide/messages.js"
import type { CompanyAddressErrors, CompanyAddressFormValues } from "./companyAddressesForm"

type Update = <K extends keyof CompanyAddressFormValues>(
  key: K,
  value: CompanyAddressFormValues[K],
) => void

export function Field({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {error ? (
        <span id={`${htmlFor}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  )
}

export function LocationFields({
  values,
  errors,
  update,
}: {
  values: CompanyAddressFormValues
  errors: CompanyAddressErrors
  update: Update
}) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field label={m.city()} htmlFor="company-address-city" error={errors.city}>
          <Input
            id="company-address-city"
            value={values.city}
            maxLength={100}
            aria-invalid={errors.city ? true : undefined}
            aria-describedby={errors.city ? "company-address-city-error" : undefined}
            onChange={(event) => update("city", event.currentTarget.value)}
          />
        </Field>
        <Field label={m.country_iso_2()} htmlFor="company-address-country" error={errors.country}>
          <Input
            id="company-address-country"
            value={values.country}
            maxLength={2}
            placeholder={m.e_g_tr()}
            aria-invalid={errors.country ? true : undefined}
            aria-describedby={errors.country ? "company-address-country-error" : undefined}
            onChange={(event) => update("country", event.currentTarget.value)}
          />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label={m.region()} htmlFor="company-address-region" error={errors.region}>
          <Input
            id="company-address-region"
            value={values.region}
            maxLength={100}
            aria-invalid={errors.region ? true : undefined}
            aria-describedby={errors.region ? "company-address-region-error" : undefined}
            onChange={(event) => update("region", event.currentTarget.value)}
          />
        </Field>
        <Field label={m.district()} htmlFor="company-address-district" error={errors.district}>
          <Input
            id="company-address-district"
            value={values.district}
            maxLength={100}
            aria-invalid={errors.district ? true : undefined}
            aria-describedby={errors.district ? "company-address-district-error" : undefined}
            onChange={(event) => update("district", event.currentTarget.value)}
          />
        </Field>
        <Field label={m.postal_code()} htmlFor="company-address-postal" error={errors.postalCode}>
          <Input
            id="company-address-postal"
            value={values.postalCode}
            maxLength={12}
            aria-invalid={errors.postalCode ? true : undefined}
            aria-describedby={errors.postalCode ? "company-address-postal-error" : undefined}
            onChange={(event) => update("postalCode", event.currentTarget.value)}
          />
        </Field>
      </div>
    </>
  )
}
