import { Button, Tabs, TabsContent } from "@openmers/ui"
import { Eye, Pencil } from "@openmers/ui/icons"
import { type ReactNode, useState } from "react"
import { LanguageTabs } from "../../components/LanguageTabs"
import { RichTextEditor } from "../../components/RichTextEditor"
import type { useSlugs } from "../../components/SlugInput"
import { TitleLine } from "../../components/TitleLine"
import { shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { renderContent } from "./markdown"
import type { PageErrors, PageFormValues, PageTranslationValues } from "./pagesForm"

export function renameTranslation(
  values: PageFormValues,
  onChange: (values: PageFormValues) => void,
  index: number,
  patch: Partial<PageTranslationValues>,
) {
  onChange({
    ...values,
    translations: values.translations.map((item, i) =>
      i === index ? { ...item, ...patch } : item,
    ),
  })
}

/** Per-language title and Markdown body for the page form's main column. */
export function PageTranslationFields({
  values,
  errors,
  onChange,
  lang,
  onLangChange,
  slugs,
  titleAction,
}: {
  values: PageFormValues
  errors: PageErrors
  onChange: (values: PageFormValues) => void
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
              placeholder={m.add_page_title()}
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
                // biome-ignore lint/security/noDangerouslySetInnerHtml: markdown-it runs with html disabled, so raw HTML never reaches the preview
                dangerouslySetInnerHTML={{ __html: renderContent(item.bodyMd) }}
              />
            ) : (
              <RichTextEditor
                aria-label={m.body()}
                value={item.bodyMd}
                placeholder={m.write_a_page_body()}
                onChange={(bodyMd) => renameTranslation(values, onChange, index, { bodyMd })}
              />
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
