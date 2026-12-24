import {
  Button,
  Hint,
  Input,
  Label,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
} from "@openmers/ui"
import { useState } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { RichTextEditor } from "../../components/RichTextEditor"
import { renderContent } from "./markdown"
import type { PostErrors, PostFormValues, PostTranslationValues } from "./postsForm"

function renameTranslation(
  values: PostFormValues,
  onChange: (values: PostFormValues) => void,
  index: number,
  patch: Partial<PostTranslationValues>,
) {
  onChange({
    ...values,
    translations: values.translations.map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    ),
  })
}

/** Per-language title, slug, excerpt and Markdown body fields. */
export function PostTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
}: {
  values: PostFormValues
  errors: PostErrors
  onChange: (values: PostFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
}) {
  const [preview, setPreview] = useState(false)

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
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { title: event.target.value })
                }
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`slug-${item.lang}`}>Slug</Label>
              <Input
                id={`slug-${item.lang}`}
                value={item.slug}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { slug: event.target.value })
                }
              />
              <Hint>Leave empty to generate from the title; an unchanged stored slug is kept.</Hint>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={`excerpt-${item.lang}`}>Excerpt</Label>
              <Textarea
                id={`excerpt-${item.lang}`}
                value={item.excerpt}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { excerpt: event.target.value })
                }
              />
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
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it runs with html disabled
                  dangerouslySetInnerHTML={{ __html: renderContent(item.bodyMd) }}
                />
              ) : (
                <RichTextEditor
                  value={item.bodyMd}
                  placeholder="Write a post body"
                  onChange={(bodyMd) => renameTranslation(values, onChange, index, { bodyMd })}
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

/** Per-language SEO fields for the translation selected in the main column. */
export function PostSeoFields({
  values,
  onChange,
  lang,
}: {
  values: PostFormValues
  onChange: (values: PostFormValues) => void
  lang: string
}) {
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]
  if (!item) return null
  const index = values.translations.indexOf(item)
  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`seoTitle-${item.lang}`}>SEO title</Label>
        <Input
          id={`seoTitle-${item.lang}`}
          value={item.seoTitle}
          onChange={(event) =>
            renameTranslation(values, onChange, index, { seoTitle: event.target.value })
          }
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor={`seoDescription-${item.lang}`}>SEO description</Label>
        <Input
          id={`seoDescription-${item.lang}`}
          value={item.seoDescription}
          onChange={(event) =>
            renameTranslation(values, onChange, index, { seoDescription: event.target.value })
          }
        />
      </div>
    </>
  )
}
