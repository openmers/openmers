import { Label, Switch } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { CategoriesField } from "./CategoriesField"
import { type FieldForm, usesOf } from "./fieldForm"
import type { FieldEntity } from "./fieldTypes"

/** Where else a field of products or variants is used: the product list, collections, categories. */
export function FieldUses({
  entity,
  form,
  onChange,
}: {
  entity: FieldEntity
  form: FieldForm
  onChange: (patch: Partial<FieldForm>) => void
}) {
  const can = usesOf(entity, form)
  const toggle = (name: "filter" | "condition", label: string) =>
    can[name] ? (
      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={`field-${name}`}>{label}</Label>
        <Switch
          id={`field-${name}`}
          checked={form[name]}
          onCheckedChange={(on) => onChange({ [name]: on })}
        />
      </div>
    ) : null
  return (
    <>
      {toggle("filter", m.filter_products_by_it())}
      {toggle("condition", m.use_in_collections())}
      {can.categories ? (
        <CategoriesField
          value={form.categories}
          onChange={(categories) => onChange({ categories })}
        />
      ) : null}
    </>
  )
}
