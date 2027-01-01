import { Alert, Button, Container, Heading, Hint, Input, Label } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { PageColumns } from "../shell/PageColumns"
import { ProductLabelsCard } from "./ProductLabelsCard"
import { ProductStatusFields } from "./ProductStatusFields"
import { ProductSeoFields, ProductTranslationFields } from "./ProductTranslationFields"
import type { FieldErrors, ProductFormValues } from "./productFormState"

/** Controlled product fields; validation happens in the caller with the contract schema. */
export function ProductForm({
  mode,
  values,
  errors,
  canSave,
  canSubmit = canSave,
  pending,
  onChange,
  onSubmit,
  header,
  mainExtra,
  asideExtra,
}: {
  mode: "create" | "edit"
  values: ProductFormValues
  errors: FieldErrors
  canSave: boolean
  /** Edit: something on the page can be written, if not the product itself. */
  canSubmit?: boolean
  pending: boolean
  onChange: (values: ProductFormValues) => void
  onSubmit: () => void
  /** Main-column content above the field card (title, conflict panel). */
  header?: ReactNode
  /** Main-column cards below the field card (personalization, variants, media). */
  mainExtra?: ReactNode
  /** Right-column cards below Status and SEO. */
  asideExtra?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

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
              </fieldset>
            </form>
          </Container>
          {mainExtra}
          {/* Saves every card of a long page, so it stays in view. */}
          {canSubmit ? (
            <div className="pointer-events-none sticky bottom-20 z-10 flex justify-end">
              <Button
                type="submit"
                form="product-form"
                className="pointer-events-auto shadow-lg"
                isLoading={pending}
              >
                {mode === "create" ? m.create() : m.save()}
              </Button>
            </div>
          ) : null}
        </>
      }
      aside={
        <>
          <Container>
            <fieldset className="flex flex-col gap-0.5" disabled={!canSave}>
              <ProductStatusFields values={values} onChange={onChange} />
            </fieldset>
          </Container>
          <ProductLabelsCard values={values} disabled={!canSave} onChange={onChange} />
          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.seo()}</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <ProductSeoFields values={values} onChange={onChange} lang={lang} />
              <div className="flex flex-col gap-1">
                <Label htmlFor="robots">{m.robots()}</Label>
                <Input
                  id="robots"
                  value={values.robots}
                  aria-invalid={errors.robots ? true : undefined}
                  aria-describedby={errors.robots ? "robots-error" : undefined}
                  onChange={(event) => onChange({ ...values, robots: event.target.value })}
                />
                {errors.robots ? (
                  <Hint id="robots-error" variant="error">
                    {errors.robots}
                  </Hint>
                ) : null}
              </div>
            </fieldset>
          </Container>
          {asideExtra}
        </>
      }
    />
  )
}
