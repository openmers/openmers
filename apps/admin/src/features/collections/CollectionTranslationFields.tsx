import { Hint, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"
import { LanguageLabel } from "../../components/LanguageLabel"
import { RichTextEditor } from "../../components/RichTextEditor"
import { m } from "../../paraglide/messages.js"
import type {
  CollectionErrors,
  CollectionFormValues,
  CollectionTranslationValues,
} from "./collectionsForm"

function renameTranslation(
  values: CollectionFormValues,
  onChange: (values: CollectionFormValues) => void,
  index: number,
  patch: Partial<CollectionTranslationValues>,
) {
  onChange({
    ...values,
    translations: values.translations.map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    ),
  })
}

/** Per-language name, slug and description fields for the collection form's main column. */
export function CollectionTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
}: {
  values: CollectionFormValues
  errors: CollectionErrors
  onChange: (values: CollectionFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label>{m.names_and_slugs()}</Label>
      <Tabs value={lang} onValueChange={onLangChange}>
        <TabsList>
          {values.translations.map((item) => (
            <TabsTrigger key={item.lang} value={item.lang}>
              <LanguageLabel code={item.lang} />
            </TabsTrigger>
          ))}
        </TabsList>
        {values.translations.map((item, index) => (
          <TabsContent key={item.lang} value={item.lang} className="flex flex-col gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={`name-${item.lang}`}>{m.name()}</Label>
              <Input
                id={`name-${item.lang}`}
                value={item.name}
                aria-invalid={errors.translations ? true : undefined}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { name: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`slug-${item.lang}`}>{m.slug()}</Label>
              <Input
                id={`slug-${item.lang}`}
                value={item.slug}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { slug: event.target.value })
                }
              />
              <Hint>{m.leave_empty_to_generate_from_the_name_an()}</Hint>
            </div>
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
      {errors.translations ? <Hint variant="error">{errors.translations}</Hint> : null}
    </div>
  )
}

/** Per-language SEO title for the active translation, shown in the aside card. */
export function CollectionSeoFields({
  values,
  onChange,
  lang,
}: {
  values: CollectionFormValues
  onChange: (values: CollectionFormValues) => void
  lang: string
}) {
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]
  if (!item) return null
  const index = values.translations.indexOf(item)
  return (
    <div className="flex flex-col gap-1">
      <Label htmlFor={`seoTitle-${item.lang}`}>{m.seo_title()}</Label>
      <Input
        id={`seoTitle-${item.lang}`}
        value={item.seoTitle}
        onChange={(event) =>
          renameTranslation(values, onChange, index, { seoTitle: event.target.value })
        }
      />
    </div>
  )
}
