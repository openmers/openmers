import { Input, Label } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { PageFormValues, PageTranslationValues } from "./pagesForm"

/** Robots and the active language's SEO fields for the page form's aside card. */
export function PageSeoFields({
  values,
  onChange,
  lang,
}: {
  values: PageFormValues
  onChange: (values: PageFormValues) => void
  lang: string
}) {
  const active = values.translations.find((item) => item.lang === lang) ?? values.translations[0]
  const index = active ? values.translations.indexOf(active) : -1

  function rename(target: number, patch: Partial<PageTranslationValues>) {
    onChange({
      ...values,
      translations: values.translations.map((item, i) =>
        i === target ? { ...item, ...patch } : item,
      ),
    })
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <Label htmlFor="robots">{m.robots()}</Label>
        <Input
          id="robots"
          value={values.robots}
          placeholder="noindex, nofollow"
          onChange={(event) => onChange({ ...values, robots: event.target.value })}
        />
      </div>
      {active && index >= 0 ? (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`seoTitle-${active.lang}`}>{m.seo_title()}</Label>
            <Input
              id={`seoTitle-${active.lang}`}
              value={active.seoTitle}
              onChange={(event) => rename(index, { seoTitle: event.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`seoDescription-${active.lang}`}>{m.seo_description()}</Label>
            <Input
              id={`seoDescription-${active.lang}`}
              value={active.seoDescription}
              onChange={(event) => rename(index, { seoDescription: event.target.value })}
            />
          </div>
        </>
      ) : null}
    </>
  )
}
