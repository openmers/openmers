import { Alert, Button, Container, Heading } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { PageColumns } from "../shell/PageColumns"
import { type FieldDef, ProductFieldRow } from "./ProductFieldRow"
import { ProductLabelsCard } from "./ProductLabelsCard"
import { ProductOptionsFields } from "./ProductOptionsFields"
import { ProductStatusFields } from "./ProductStatusFields"
import { ProductSeoFields, ProductTranslationFields } from "./ProductTranslationFields"
import type { FieldErrors, ProductField, ProductFormValues } from "./productFormState"
import { newVariantsHint } from "./productOptionsForm"

export const productFields: FieldDef[] = [
  { name: "robots", label: m.robots() },
  { name: "status", label: m.status(), status: true },
  {
    name: "sku",
    label: m.sku(),
    createOnly: true,
    hint: m.generated_from_the_title_when_left_empty(),
  },
  { name: "taxCategoryCode", label: m.tax_category(), createOnly: true },
  { name: "price", label: m.price(), createOnly: true },
  { name: "quantity", label: m.in_stock(), createOnly: true },
]

const SEO_FIELDS = new Set<ProductField>(["robots"])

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
  priceCurrency,
  hasStock = false,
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
  /** Create: currency of the base price list; without one there is no price field. */
  priceCurrency?: string
  /** Create: whether there is a warehouse to put stock in. */
  hasStock?: boolean
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  const shown = productFields
    .filter((field) => mode === "create" || !field.createOnly)
    .filter((field) => field.name !== "price" || priceCurrency)
    .filter((field) => field.name !== "quantity" || hasStock)
    .map((field) =>
      field.name === "price"
        ? { ...field, label: m.price_3({ priceCurrency: priceCurrency ?? "" }) }
        : field,
    )
  const statusField = shown.find((field) => field.status)
  const seoFields = shown.filter((field) => SEO_FIELDS.has(field.name))
  const mainFields = shown.filter((field) => !field.status && !SEO_FIELDS.has(field.name))
  const row = (field: FieldDef) => (
    <ProductFieldRow
      key={field.name}
      field={field}
      values={values}
      errors={errors}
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
            <form id="product-form" className="flex flex-col gap-3" onSubmit={submit} noValidate>
              {errors.form ? (
                <Alert variant="error" data-error="">
                  {errors.form}
                </Alert>
              ) : null}
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                <ProductTranslationFields
                  values={values}
                  errors={errors}
                  onChange={onChange}
                  lang={lang}
                  onLangChange={setLang}
                />
                {mode === "create" ? (
                  <ProductOptionsFields
                    rows={values.options}
                    error={errors.options}
                    hint={newVariantsHint(values.options)}
                    onChange={(options) => onChange({ ...values, options })}
                  />
                ) : null}
                {mainFields.map(row)}
              </fieldset>
              <div className="flex items-center justify-end gap-2">
                {children}
                {canSave && mode === "create" ? (
                  <Button type="submit" isLoading={pending}>
                    {m.create()}
                  </Button>
                ) : null}
              </div>
            </form>
          </Container>
          {mainExtra}
          {/* Saves every card of a long page, so it stays in view. */}
          {canSave && mode === "edit" ? (
            <div className="pointer-events-none sticky bottom-20 z-10 flex justify-end">
              <Button
                type="submit"
                form="product-form"
                className="pointer-events-auto shadow-lg"
                isLoading={pending}
              >
                {m.save()}
              </Button>
            </div>
          ) : null}
        </>
      }
      aside={
        <>
          {statusField ? (
            <Container>
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                <ProductStatusFields values={values} onChange={onChange}>
                  {row(statusField)}
                </ProductStatusFields>
              </fieldset>
            </Container>
          ) : null}
          <ProductLabelsCard values={values} disabled={!canSave} onChange={onChange} />
          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.seo()}</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <ProductSeoFields values={values} onChange={onChange} lang={lang} />
              {seoFields.map(row)}
            </fieldset>
          </Container>
          {asideExtra}
        </>
      }
    />
  )
}
