import { Alert, Button, Tabs, TabsContent } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { SearchListing } from "../../components/SearchListing"
import { useSlugs } from "../../components/SlugInput"
import { TitleLine } from "../../components/TitleLine"
import { firstLanguage, shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { pageStackClass } from "../shell/PageContainer"
import type { TagErrors, TagFormValues, TagTranslationValues } from "./tagsForm"

/** Controlled tag fields; the caller validates against the mirrored contract rules. */
export function TagForm({
  mode,
  values,
  errors,
  canSave,
  pending,
  onChange,
  onSubmit,
  heading,
  titleAction,
}: {
  mode: "create" | "edit"
  values: TagFormValues
  errors: TagErrors
  canSave: boolean
  pending: boolean
  onChange: (values: TagFormValues) => void
  onSubmit: () => void
  /** Name of the page for those who cannot see it; the title field shows it to others. */
  heading: string
  /** At the end of the title's line. */
  titleAction?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))
  const shown = shownTranslations(values.translations, languages)
  const slugs = useSlugs(
    values.translations,
    values.translations.map((item) => item.name),
  )

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  function rename(index: number, patch: Partial<TagTranslationValues>) {
    onChange({
      ...values,
      translations: values.translations.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    })
  }

  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]

  return (
    <form className={pageStackClass} onSubmit={submit} noValidate>
      <h1 className="sr-only">{heading}</h1>
      {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
      <fieldset disabled={!canSave}>
        <Tabs value={lang} onValueChange={setLang}>
          <LanguageTabs langs={shown.map((entry) => entry.lang)} />
          {shown.map(({ index, ...entry }) => (
            <TabsContent key={entry.lang} value={entry.lang}>
              <TitleLine
                id={`name-${entry.lang}`}
                label={m.name()}
                placeholder={m.add_tag_name()}
                value={entry.name}
                maxLength={200}
                error={errors.translations}
                actions={titleAction}
                onChange={(name) =>
                  rename(index, { name, slug: slugs.follow(entry.lang, name, entry.slug) })
                }
              />
            </TabsContent>
          ))}
        </Tabs>
      </fieldset>
      {item ? (
        <SearchListing
          key={item.lang}
          section="tag"
          item={item}
          slugs={slugs}
          disabled={!canSave}
          onChange={(patch) => rename(values.translations.indexOf(item), patch)}
        />
      ) : null}
      {canSave ? (
        <div className="flex justify-end">
          <Button type="submit" isLoading={pending}>
            {mode === "create" ? m.create() : m.save()}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
