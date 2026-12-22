import {
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import type {
  FieldErrors,
  ProductField,
  ProductFormValues,
  ProductStatus,
} from "./productFormState"
import { statusLabel } from "./productFormState"

export type FieldDef = {
  name: ProductField
  label: string
  createOnly?: boolean
  status?: boolean
  hint?: string
}

function StatusSelect({
  value,
  onChange,
}: {
  value: ProductStatus
  onChange: (value: ProductStatus) => void
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as ProductStatus)}>
      <SelectTrigger id="status" aria-labelledby="status-label">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(statusLabel).map(([option, label]) => (
          <SelectItem key={option} value={option}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function TaxCategorySelect({
  value,
  onChange,
  categories,
}: {
  value: string
  onChange: (value: string) => void
  categories: { code: string; name: string }[]
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id="taxCategoryCode" aria-labelledby="taxCategoryCode-label">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {categories.map((category) => (
          <SelectItem key={category.code} value={category.code}>
            {category.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function ProductFieldRow({
  field,
  values,
  errors,
  onChange,
  taxCategories,
}: {
  field: FieldDef
  values: ProductFormValues
  errors: FieldErrors
  onChange: (values: ProductFormValues) => void
  taxCategories: { code: string; name: string }[]
}) {
  const error = errors[field.name]
  const value = String(values[field.name] ?? "")
  const props = {
    id: field.name,
    value,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${field.name}-error` : undefined,
    onChange: (event: { target: { value: string } }) =>
      onChange({ ...values, [field.name]: event.target.value }),
  }
  return (
    <div className="flex flex-col gap-1">
      <Label id={`${field.name}-label`} htmlFor={field.name}>
        {field.label}
      </Label>
      {field.status ? (
        <StatusSelect
          value={values.status}
          onChange={(status) => onChange({ ...values, status })}
        />
      ) : field.name === "taxCategoryCode" ? (
        <TaxCategorySelect
          value={values.taxCategoryCode}
          categories={taxCategories}
          onChange={(taxCategoryCode) => onChange({ ...values, taxCategoryCode })}
        />
      ) : (
        <Input {...props} />
      )}
      {error ? (
        <Hint id={`${field.name}-error`} variant="error">
          {error}
        </Hint>
      ) : field.hint ? (
        <Hint>{field.hint}</Hint>
      ) : null}
    </div>
  )
}
