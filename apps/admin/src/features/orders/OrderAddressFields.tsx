import { Input, Label } from "@openmers/ui"

export const ADDRESS_FIELDS = [
  { name: "firstName", label: "First name", required: false },
  { name: "lastName", label: "Last name", required: false },
  { name: "addressLine1", label: "Address", required: true },
  { name: "addressLine2", label: "Address line 2", required: false },
  { name: "city", label: "City", required: true },
  { name: "region", label: "Region", required: false },
  { name: "postalCode", label: "Postal code", required: false },
  { name: "country", label: "Country (2 letters)", required: true },
  { name: "phone", label: "Phone", required: false },
] as const

/** Address input grid; `prefix` keeps labels and names unique when two grids share a form. */
export function OrderAddressFields({
  idPrefix,
  namePrefix = "",
  disabled,
}: {
  idPrefix: string
  namePrefix?: string
  disabled?: boolean
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {ADDRESS_FIELDS.map((field) => (
        <div key={field.name} className="flex flex-col gap-1">
          <Label htmlFor={`${idPrefix}-${field.name}`}>{field.label}</Label>
          <Input
            id={`${idPrefix}-${field.name}`}
            name={`${namePrefix}${field.name}`}
            autoComplete="off"
            required={field.required}
            disabled={disabled}
          />
        </div>
      ))}
    </div>
  )
}
