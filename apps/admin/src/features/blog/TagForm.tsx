import {
  Alert,
  Button,
  Container,
  Hint,
  Input,
  Label,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@openmers/ui"
import type { FormEvent, ReactNode } from "react"
import { LanguageLabel } from "../../components/LanguageLabel"
import { SlugField, useSlugs } from "../../components/SlugField"
import { firstLanguage, shownTranslations, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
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
  children,
}: {
  mode: "create" | "edit"
  values: TagFormValues
  errors: TagErrors
  canSave: boolean
  pending: boolean
  onChange: (values: TagFormValues) => void
  onSubmit: () => void
  children?: ReactNode
}) {
  const languages = useShopLanguages()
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

  return (
    <Container>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
        <fieldset className="flex flex-col gap-3" disabled={!canSave}>
          <Tabs defaultValue={firstLanguage(values.translations, languages)}>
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
                  <Label htmlFor={`name-${item.lang}`}>{m.name()}</Label>
                  <Input
                    id={`name-${item.lang}`}
                    value={item.name}
                    maxLength={200}
                    aria-invalid={errors.translations ? true : undefined}
                    onChange={(event) =>
                      rename(index, {
                        name: event.target.value,
                        slug: slugs.follow(item.lang, event.target.value, item.slug),
                      })
                    }
                  />
                </div>
                <SlugField
                  lang={item.lang}
                  value={item.slug}
                  name={item.name}
                  slugs={slugs}
                  onChange={(slug) => rename(index, { slug })}
                />
              </TabsContent>
            ))}
          </Tabs>
          {errors.translations ? <Hint variant="error">{errors.translations}</Hint> : null}
        </fieldset>
        <div className="flex items-center justify-end gap-2">
          {children}
          {canSave ? (
            <Button type="submit" isLoading={pending}>
              {mode === "create" ? m.create() : m.save()}
            </Button>
          ) : null}
        </div>
      </form>
    </Container>
  )
}
