import { Tabs, TabsContent } from "@openmers/ui"
import type { ReactNode } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { RichTextEditor } from "../../components/RichTextEditor"
import type { useSlugs } from "../../components/SlugInput"
import { TitleLine } from "../../components/TitleLine"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import type {
  CollectionErrors,
  CollectionFormValues,
  CollectionTranslationValues,
} from "./collectionsForm"

export function renameTranslation(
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

/** Per-language name and description fields for the collection form's main column. */
export function CollectionTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
  slugs,
  titleAction,
}: {
  values: CollectionFormValues
  errors: CollectionErrors
  onChange: (values: CollectionFormValues) => void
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
        <LanguageTabs label={m.names_and_slugs()} langs={shown.map((item) => item.lang)} />
        {shown.map(({ index, ...item }) => (
          <TabsContent key={item.lang} value={item.lang} className="flex flex-col gap-3">
            <TitleLine
              id={`name-${item.lang}`}
              label={m.name()}
              placeholder={m.add_collection_name()}
              value={item.name}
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
