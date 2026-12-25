import { Hint, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"
import { LanguageLabel } from "../../components/LanguageLabel"
import { RichTextEditor } from "../../components/RichTextEditor"
import { SlugField, useSlugs } from "../../components/SlugField"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import type { FieldErrors, ProductFormValues, ProductTranslationValues } from "./productFormState"

function renameTranslation(
  values: ProductFormValues,
  onChange: (values: ProductFormValues) => void,
  index: number,
  patch: Partial<ProductTranslationValues>,
) {
  onChange({
    ...values,
    translations: values.translations.map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    ),
  })
}

/** Per-language title, handle and description fields for the product form's main column. */
export function ProductTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
}: {
  values: ProductFormValues
  errors: FieldErrors
  onChange: (values: ProductFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
}) {
  const shown = shownTranslations(values.translations, useShopLanguages())
  const slugs = useSlugs(
    values.translations,
    values.translations.map((item) => item.name),
  )
  return (
    <div className="flex flex-col gap-2">
      <Label>{m.translations()}</Label>
      <Tabs value={lang} onValueChange={onLangChange}>
        <TabsList>
          {shown.map((item) => (
            <TabsTrigger key={item.lang} value={item.lang}>
              <LanguageLabel code={item.lang} />
            </TabsTrigger>
          ))}
        </TabsList>
        {shown.map(({ index, ...item }) => (
          <TabsContent key={item.lang} value={item.lang} className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`name-${item.lang}`}>{m.title()}</Label>
              <Input
                id={`name-${item.lang}`}
                value={item.name}
                maxLength={300}
                aria-invalid={errors.translations ? true : undefined}
                aria-describedby={errors.translations ? "translations-error" : undefined}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, {
                    name: event.target.value,
                    slug: slugs.follow(item.lang, event.target.value, item.slug),
                  })
                }
              />
            </div>
            <SlugField
              lang={item.lang}
              value={item.slug}
              name={item.name}
              slugs={slugs}
              onChange={(slug) => renameTranslation(values, onChange, index, { slug })}
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor={`description-${item.lang}`}>{m.description()}</Label>
              <RichTextEditor
                value={item.description}
                placeholder={m.write_a_description()}
                onChange={(description) =>
                  renameTranslation(values, onChange, index, { description })
                }
              />
            </div>
          </TabsContent>
        ))}
      </Tabs>
      {errors.translations ? (
        <Hint id="translations-error" variant="error">
          {errors.translations}
        </Hint>
      ) : null}
    </div>
  )
}

/** Per-language SEO title and description for the active translation, shown in the aside card. */
export function ProductSeoFields({
  values,
  onChange,
  lang,
}: {
  values: ProductFormValues
  onChange: (values: ProductFormValues) => void
  lang: string
}) {
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]
  if (!item) return null
  const index = values.translations.indexOf(item)
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`seoTitle-${item.lang}`}>{m.seo_title()}</Label>
        <Input
          id={`seoTitle-${item.lang}`}
          value={item.seoTitle}
          maxLength={200}
          onChange={(event) =>
            renameTranslation(values, onChange, index, { seoTitle: event.target.value })
          }
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`seoDescription-${item.lang}`}>{m.seo_description()}</Label>
        <Input
          id={`seoDescription-${item.lang}`}
          value={item.seoDescription}
          maxLength={500}
          onChange={(event) =>
            renameTranslation(values, onChange, index, { seoDescription: event.target.value })
          }
        />
      </div>
    </>
  )
}
