import { Alert, Button, Container, Heading } from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { PageColumns } from "../shell/PageColumns"
import { type FieldDef, ProductFieldRow } from "./ProductFieldRow"
import type { FieldErrors, ProductField, ProductFormValues } from "./productFormState"

export const productFields: FieldDef[] = [
  { name: "lang", label: "Language", createOnly: true },
  { name: "name", label: "Title" },
  { name: "status", label: "Status", status: true },
  { name: "slug", label: "Handle" },
  { name: "description", label: "Description", multiline: true },
  { name: "seoTitle", label: "SEO title" },
  { name: "seoDescription", label: "SEO description", multiline: true },
  { name: "robots", label: "Robots" },
  { name: "sku", label: "SKU", createOnly: true },
  { name: "taxCategoryCode", label: "Tax category", createOnly: true },
]

const SEO_FIELDS = new Set<ProductField>(["seoTitle", "seoDescription", "robots"])

/** Controlled product fields; validation happens in the caller with the contract schema. */
export function ProductForm({
  mode,
  values,
  errors,
  canSave,
  pending,
  onChange,
  onSubmit,
  children,
  taxCategories = [],
  header,
  mainExtra,
  asideExtra,
}: {
  mode: "create" | "edit"
  values: ProductFormValues
  errors: FieldErrors
  canSave: boolean
  pending: boolean
  onChange: (values: ProductFormValues) => void
  onSubmit: () => void
  children?: ReactNode
  /** Codes from `admin.tax.categories.list`; empty until the query resolves. */
  taxCategories?: { code: string; name: string }[]
  /** Main-column content above the field card (title, conflict panel). */
  header?: ReactNode
  /** Main-column cards below the field card (personalization, variants, media). */
  mainExtra?: ReactNode
  /** Right-column cards below Status and SEO. */
  asideExtra?: ReactNode
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  const shown = productFields.filter((field) => mode === "create" || !field.createOnly)
  const statusField = shown.find((field) => field.status)
  const seoFields = shown.filter((field) => SEO_FIELDS.has(field.name))
  const mainFields = shown.filter((field) => !field.status && !SEO_FIELDS.has(field.name))
  const row = (field: FieldDef) => (
    <ProductFieldRow
      key={field.name}
      field={field}
      values={values}
      errors={errors}
      canSave={canSave}
      onChange={onChange}
      taxCategories={taxCategories}
    />
  )

  return (
    <PageColumns
      main={
        <>
          {header}
          <Container>
            <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
              {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                {mainFields.map(row)}
              </fieldset>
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
          {mainExtra}
        </>
      }
      aside={
        <>
          {statusField ? (
            <Container>
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                {row(statusField)}
              </fieldset>
            </Container>
          ) : null}
          <Container className="flex flex-col gap-3">
            <Heading level="h2">SEO</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              {seoFields.map(row)}
            </fieldset>
          </Container>
          {asideExtra}
        </>
      }
    />
  )
}
