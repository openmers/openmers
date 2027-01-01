import { Alert, Button, Container } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { SearchListing } from "../../components/SearchListing"
import { useSlugs } from "../../components/SlugInput"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { PageColumns } from "../shell/PageColumns"
import { ProductLabelsCard } from "./ProductLabelsCard"
import { ProductStatusFields } from "./ProductStatusFields"
import { ProductTranslationFields, renameTranslation } from "./ProductTranslationFields"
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
  heading,
  header,
  media,
  titleAction,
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
  /** Name of the page for those who cannot see it; the title field shows it to others. */
  heading: string
  /** Main-column content above everything (conflict panel). */
  header?: ReactNode
  /** Pictures and videos, above the title. */
  media?: ReactNode
  /** At the end of the title's line. */
  titleAction?: ReactNode
  /** Main-column cards below the texts (variants, custom fields, filters). */
  mainExtra?: ReactNode
  /** Right-column cards below the status and the labels. */
  asideExtra?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))

  const slugs = useSlugs(
    values.translations,
    values.translations.map((entry) => entry.name),
  )
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <PageColumns
      main={
        <>
          <h1 className="sr-only">{heading}</h1>
          {header}
          {media}
          <form id="product-form" className="flex flex-col gap-3" onSubmit={submit} noValidate>
            {errors.form ? (
              <Alert variant="error" data-error="">
                {errors.form}
              </Alert>
            ) : null}
            <fieldset disabled={!canSave}>
              <ProductTranslationFields
                values={values}
                errors={errors}
                onChange={onChange}
                lang={lang}
                onLangChange={setLang}
                slugs={slugs}
                titleAction={titleAction}
              />
            </fieldset>
          </form>
          {mainExtra}
          {item ? (
            <SearchListing
              key={item.lang}
              section="products"
              item={item}
              text={item.description}
              slugs={slugs}
              robots={{
                value: values.robots,
                error: errors.robots,
                onChange: (robots) => onChange({ ...values, robots }),
              }}
              disabled={!canSave}
              onChange={(patch) =>
                renameTranslation(values, onChange, values.translations.indexOf(item), patch)
              }
            />
          ) : null}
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
          {asideExtra}
        </>
      }
    />
  )
}
