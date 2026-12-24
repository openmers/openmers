import { Hint, Input, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

type Company = { legalName: string; phone: string; taxId: string }

const FIELDS: { name: keyof Company; label: string; hint: string }[] = [
  {
    name: "legalName",
    label: m.company_name(),
    hint: m.the_company_behind_the_shop_your_policies_and(),
  },
  { name: "phone", label: m.phone(), hint: m.printed_in_your_policies_leave_empty_to_hide() },
  {
    name: "taxId",
    label: m.tax_and_register_numbers(),
    hint: m.printed_in_your_policies_as_you_write_it(),
  },
]

/** What only the legal texts of the shop print. */
export function StoreCompanyFields({
  value,
  onChange,
}: {
  value: Company
  onChange: (value: Company) => void
}) {
  return FIELDS.map(({ name, label, hint }) => (
    <div key={name} className="flex flex-col gap-1">
      <Label htmlFor={`store-${name}`}>{label}</Label>
      <Input
        id={`store-${name}`}
        maxLength={200}
        value={value[name]}
        onChange={(event) => onChange({ ...value, [name]: event.target.value })}
      />
      <Hint>{hint}</Hint>
    </div>
  ))
}
