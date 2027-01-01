import { Tabs, TabsContent } from "@openmers/ui"
import type { ReactNode } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { RichTextEditor } from "../../components/RichTextEditor"
import type { useSlugs } from "../../components/SlugInput"
import { TitleLine } from "../../components/TitleLine"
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
            <TitleLine
              id={`name-${item.lang}`}
              label={m.title()}
              placeholder={m.add_product_title()}
              value={item.name}
              maxLength={300}
              error={errors.translations}
              actions={titleAction}
              onChange={(name) =>
                renameTranslation(values, onChange, index, {
                  name,
                  slug: slugs.follow(item.lang, name, item.slug),
                })
              }
            />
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
