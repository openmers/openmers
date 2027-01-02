import { COUNTRY_CODES } from "@openmers/contract/countries"
import {
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { countryName } from "../../lib/recordLookup"
import { m } from "../../paraglide/messages.js"

export const ADDRESS_FIELDS = [
  { name: "firstName", label: m.first_name(), required: false },
  { name: "lastName", label: m.last_name(), required: false },
  { name: "company", label: m.company_name(), required: false },
  { name: "addressLine1", label: m.address(), required: true },
  { name: "addressLine2", label: m.address_line_2(), required: false },
  { name: "city", label: m.city(), required: true },
  { name: "district", label: m.district(), required: false },
  { name: "region", label: m.region(), required: false },
  { name: "postalCode", label: m.postal_code(), required: false },
  { name: "country", label: m.country(), required: true },
  { name: "phone", label: m.phone(), required: false },
] as const

const COUNTRIES = COUNTRY_CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) =>
  a.name.localeCompare(b.name),
)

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
          {field.name === "country" && (anyCountry || !defaults) ? (
            <Select
              name={`${namePrefix}country`}
              defaultValue={typeof defaults?.country === "string" ? defaults.country : undefined}
              disabled={disabled}
            >
              <SelectTrigger id={`${idPrefix}-country`}>
                <SelectValue placeholder={m.choose_a_country()} />
              </SelectTrigger>
              <SelectContent>
                {COUNTRIES.map(({ code, name }) => (
                  <SelectItem key={code} value={code}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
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
          )}
        </div>
      ))}
    </div>
  )
}
