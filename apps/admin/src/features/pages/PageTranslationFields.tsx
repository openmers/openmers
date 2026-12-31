import { Button, Hint, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"
import { Eye, Pencil } from "@openmers/ui/icons"
import { useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { RichTextEditor } from "../../components/RichTextEditor"
import { SlugField, useSlugs } from "../../components/SlugField"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { renderContent } from "./markdown"
import type { PageErrors, PageFormValues, PageTranslationValues } from "./pagesForm"

/** Per-language title, slug and Markdown body for the page form's main column. */
export function PageTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
}: {
  values: PageFormValues
  errors: PageErrors
  onChange: (values: PageFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
}) {
  const shown = shownTranslations(values.translations, useShopLanguages())
  const slugs = useSlugs(
    values.translations,
    values.translations.map((item) => item.title),
  )
  const [preview, setPreview] = useState(false)

  function rename(index: number, patch: Partial<PageTranslationValues>) {
    onChange({
      ...values,
      translations: values.translations.map((item, i) =>
        i === index ? { ...item, ...patch } : item,
      ),
    })
  }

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
              <Label htmlFor={`title-${item.lang}`}>{m.title()}</Label>
              <Input
                id={`title-${item.lang}`}
                value={item.title}
                aria-invalid={errors.translations ? true : undefined}
                onChange={(event) =>
                  rename(index, {
                    title: event.target.value,
                    slug: slugs.follow(item.lang, event.target.value, item.slug),
                  })
                }
              />
            </div>
            <SlugField
              lang={item.lang}
              value={item.slug}
              name={item.title}
              slugs={slugs}
              onChange={(slug) => rename(index, { slug })}
            />
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor={`body-${item.lang}`}>{m.body()}</Label>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => setPreview((current) => !current)}
                >
                  {preview ? <Pencil aria-hidden /> : <Eye aria-hidden />}
                  {preview ? m.edit() : m.preview()}
                </Button>
              </div>
              {preview ? (
                <div
                  className="min-h-64 space-y-3 rounded-lg border border-border bg-card p-4 text-sm"
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it runs with html disabled, so raw HTML never reaches the preview
                  dangerouslySetInnerHTML={{ __html: renderContent(item.bodyMd) }}
                />
              ) : (
                <RichTextEditor
                  value={item.bodyMd}
                  placeholder={m.write_a_page_body()}
                  onChange={(bodyMd) => rename(index, { bodyMd })}
                />
              )}
            </div>
          </TabsContent>
        ))}
      </Tabs>
      {errors.translations ? <Hint variant="error">{errors.translations}</Hint> : null}
    </div>
  )
}
