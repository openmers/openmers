import { Hint, Tabs, TabsContent, TitleInput } from "@openmers/ui"
import type { ReactNode } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { RichTextEditor } from "../../components/RichTextEditor"
import type { useSlugs } from "../../components/SlugField"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import type { FieldErrors, ProductFormValues, ProductTranslationValues } from "./productFormState"

export function renameTranslation(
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

/** The title and the description of a product in each language, written in place. */
export function ProductTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
  slugs,
  titleAction,
}: {
  values: ProductFormValues
  errors: FieldErrors
  onChange: (values: ProductFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
  slugs: ReturnType<typeof useSlugs>
  /** At the end of the title's line. */
  titleAction?: ReactNode
}) {
  const shown = shownTranslations(values.translations, useShopLanguages())
  return (
    <div className="flex flex-col gap-2">
      <Tabs value={lang} onValueChange={onLangChange}>
        <LanguageTabs label={m.translations()} langs={shown.map((item) => item.lang)} />
        {shown.map(({ index, ...item }) => (
          <TabsContent key={item.lang} value={item.lang} className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <TitleInput
                  id={`name-${item.lang}`}
                  aria-label={m.title()}
                  placeholder={m.add_product_title()}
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
              {titleAction}
            </div>
            {errors.translations ? (
              <Hint id="translations-error" variant="error">
                {errors.translations}
              </Hint>
            ) : null}
            <RichTextEditor
              aria-label={m.description()}
              value={item.description}
              placeholder={m.write_a_description()}
              onChange={(description) =>
                renameTranslation(values, onChange, index, { description })
              }
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
