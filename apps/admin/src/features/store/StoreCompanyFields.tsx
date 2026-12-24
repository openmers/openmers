import { Hint, Input, Label } from "@openmers/ui"

type Company = { legalName: string; phone: string; taxId: string }

const FIELDS: { name: keyof Company; label: string; hint: string }[] = [
  {
    name: "legalName",
    label: "Company name",
    hint: "The company behind the shop. Your policies and sales agreements name it; without it they use the store name.",
  },
  { name: "phone", label: "Phone", hint: "Printed in your policies. Leave empty to hide." },
  {
    name: "taxId",
    label: "Tax and register numbers",
    hint: "Printed in your policies as you write it, such as the tax office and number or the MERSİS number.",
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
