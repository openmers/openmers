import { Button, Label, Tabs, TabsContent, Textarea } from "@openmers/ui"
import { Eye, Pencil } from "@openmers/ui/icons"
import { type ReactNode, useState } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { RichTextEditor } from "../../components/RichTextEditor"
import type { useSlugs } from "../../components/SlugInput"
import { TitleLine } from "../../components/TitleLine"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { renderContent } from "./markdown"
import type { PostErrors, PostFormValues, PostTranslationValues } from "./postsForm"

export function renameTranslation(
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

/** Per-language title, excerpt and Markdown body fields. */
export function PostTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
  slugs,
  titleAction,
}: {
  values: PostFormValues
  errors: PostErrors
  onChange: (values: PostFormValues) => void
  lang: string
  onLangChange: (lang: string) => void
  slugs: ReturnType<typeof useSlugs>
  /** At the end of the title's line. */
  titleAction?: ReactNode
}) {
  const shown = shownTranslations(values.translations, useShopLanguages())
  const [preview, setPreview] = useState(false)

  return (
    <div className="flex flex-col gap-2">
      <Tabs value={lang} onValueChange={onLangChange}>
        <LanguageTabs label={m.translations()} langs={shown.map((item) => item.lang)} />
        {shown.map(({ index, ...item }) => (
          <TabsContent key={item.lang} value={item.lang} className="flex flex-col gap-3">
            <TitleLine
              id={`title-${item.lang}`}
              label={m.title()}
              placeholder={m.add_post_title()}
              value={item.title}
              error={errors.translations}
              actions={
                <>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    onClick={() => setPreview((current) => !current)}
                  >
                    {preview ? <Pencil aria-hidden /> : <Eye aria-hidden />}
                    {preview ? m.edit() : m.preview()}
                  </Button>
                  {titleAction}
                </>
              }
              onChange={(title) =>
                renameTranslation(values, onChange, index, {
                  title,
                  slug: slugs.follow(item.lang, title, item.slug),
                })
              }
            />
            {preview ? (
              <div
                className="min-h-64 space-y-3 rounded-lg border border-border bg-card p-4 text-sm"
                // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it runs with html disabled
                dangerouslySetInnerHTML={{ __html: renderContent(item.bodyMd) }}
              />
            ) : (
              <RichTextEditor
                aria-label={m.body()}
                value={item.bodyMd}
                placeholder={m.write_a_post_body()}
                onChange={(bodyMd) => renameTranslation(values, onChange, index, { bodyMd })}
              />
            )}
            <div className="flex flex-col gap-1">
              <Label htmlFor={`excerpt-${item.lang}`}>{m.excerpt()}</Label>
              <Textarea
                id={`excerpt-${item.lang}`}
                value={item.excerpt}
                onChange={(event) =>
                  renameTranslation(values, onChange, index, { excerpt: event.target.value })
                }
              />
            </div>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
