import { Button, Hint, Input, Label, Tabs, TabsContent, TabsList, TabsTrigger } from "@openmers/ui"
import { useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { RichTextEditor } from "../../components/RichTextEditor"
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
      <Label>Translations</Label>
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
              <Label htmlFor={`title-${item.lang}`}>Title</Label>
              <Input
                id={`title-${item.lang}`}
                value={item.title}
                aria-invalid={errors.translations ? true : undefined}
                onChange={(event) => rename(index, { title: event.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`slug-${item.lang}`}>Slug</Label>
              <Input
                id={`slug-${item.lang}`}
                value={item.slug}
                onChange={(event) => rename(index, { slug: event.target.value })}
              />
              <Hint>Leave empty to generate from the title; an unchanged stored slug is kept.</Hint>
            </div>
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <Label htmlFor={`body-${item.lang}`}>Body</Label>
                <Button
                  type="button"
                  size="small"
                  variant="secondary"
                  onClick={() => setPreview((current) => !current)}
                >
                  {preview ? "Edit" : "Preview"}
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
                  placeholder="Write a page body"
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
