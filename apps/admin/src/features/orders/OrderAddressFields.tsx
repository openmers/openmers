import { Input, Label } from "@openmers/ui"

export const ADDRESS_FIELDS = [
  { name: "firstName", label: "First name", required: false },
  { name: "lastName", label: "Last name", required: false },
  { name: "company", label: "Company name", required: false },
  { name: "addressLine1", label: "Address", required: true },
  { name: "addressLine2", label: "Address line 2", required: false },
  { name: "city", label: "City", required: true },
  { name: "district", label: "District", required: false },
  { name: "region", label: "Region", required: false },
  { name: "postalCode", label: "Postal code", required: false },
  { name: "country", label: "Country (2 letters)", required: true },
  { name: "phone", label: "Phone", required: false },
] as const

/** The typed address; empty fields come back `undefined`, so they clear what was there. */
export function readOrderAddress(data: FormData, prefix = "") {
  const field = (name: string) => String(data.get(`${prefix}${name}`) ?? "").trim()
  return {
    ...Object.fromEntries(
      ADDRESS_FIELDS.map((entry) => [entry.name, field(entry.name) || undefined]),
    ),
    addressLine1: field("addressLine1"),
    city: field("city"),
    country: field("country").toUpperCase(),
  }
}

/** Address input grid; `prefix` keeps labels and names unique when two grids share a form. */
export function OrderAddressFields({
  idPrefix,
  namePrefix = "",
  disabled,
  defaults,
  anyCountry = false,
}: {
  idPrefix: string
  namePrefix?: string
  disabled?: boolean
  /** Stored address to correct; its country is fixed. */
  defaults?: Record<string, unknown>
  /** The country can be changed too. */
  anyCountry?: boolean
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {ADDRESS_FIELDS.map((field) => (
        <div key={field.name} className="flex flex-col gap-1">
          <Label htmlFor={`${idPrefix}-${field.name}`}>{field.label}</Label>
          <Input
            id={`${idPrefix}-${field.name}`}
            name={`${namePrefix}${field.name}`}
            autoComplete="off"
            required={field.required}
            disabled={disabled}
            defaultValue={
              typeof defaults?.[field.name] === "string" ? String(defaults[field.name]) : ""
            }
            readOnly={!anyCountry && defaults !== undefined && field.name === "country"}
          />
        </div>
      ))}
    </div>
  )
}
