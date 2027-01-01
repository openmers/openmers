import { Alert, Button, Container } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { DateProperty, StatusProperty } from "../../components/PropertyFields"
import { SearchListing } from "../../components/SearchListing"
import { useSlugs } from "../../components/SlugInput"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { pageStackClass } from "../shell/PageContainer"
import { PageTranslationFields, renameTranslation } from "./PageTranslationFields"
import type { PageErrors, PageFormValues } from "./pagesForm"

const STATUSES = [
  { value: "published" as const, label: m.published(), color: "green" as const },
  { value: "draft" as const, label: m.draft(), color: "grey" as const },
]

/** Controlled page fields; the caller validates against the mirrored contract rules. */
export function PageForm({
  mode,
  values,
  errors,
  canSave,
  pending,
  channels,
  channelIds,
  onChange,
  onChannelChange,
  onSubmit,
  heading,
  titleAction,
  mainExtra,
  children,
}: {
  mode: "create" | "edit"
  values: PageFormValues
  errors: PageErrors
  canSave: boolean
  pending: boolean
  /** `undefined` when the admin cannot list channels; the section is then hidden. */
  channels?: ChannelOption[]
  channelIds: string[]
  onChange: (values: PageFormValues) => void
  onChannelChange: (channelIds: string[]) => void
  onSubmit: () => void
  /** Name of the page for those who cannot see it; the title field shows it to others. */
  heading: string
  /** What can be done with the record, at the end of the title's line. */
  titleAction?: ReactNode
  /** Main-column cards below the form card. */
  mainExtra?: ReactNode
  children?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))
  const slugs = useSlugs(
    values.translations,
    values.translations.map((entry) => entry.title),
  )
  const item = values.translations.find((entry) => entry.lang === lang) ?? values.translations[0]

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <PageColumns
      main={
        <>
          <h1 className="sr-only">{heading}</h1>
          <form className={pageStackClass} onSubmit={submit} noValidate>
            {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <PageTranslationFields
                values={values}
                errors={errors}
                onChange={onChange}
                lang={lang}
                onLangChange={setLang}
                slugs={slugs}
                titleAction={titleAction}
              />
            </fieldset>

            {channels ? (
              <Container className="empty:hidden">
                <ChannelsField
                  channels={channels}
                  value={channelIds}
                  noun={m.page_2()}
                  disabled={!canSave}
                  onChange={onChannelChange}
                />
              </Container>
            ) : null}

            {item ? (
              <SearchListing
                key={item.lang}
                section="pages"
                item={{ ...item, name: item.title }}
                text={item.bodyMd}
                slugs={slugs}
                robots={{
                  value: values.robots,
                  onChange: (robots) => onChange({ ...values, robots }),
                }}
                disabled={!canSave}
                onChange={(patch) =>
                  renameTranslation(values, onChange, values.translations.indexOf(item), patch)
                }
              />
            ) : null}
            <div className="flex items-center justify-end gap-2">
              {children}
              {canSave ? (
                <Button type="submit" isLoading={pending}>
                  {mode === "create" ? m.create() : m.save()}
                </Button>
              ) : null}
            </div>
          </form>
          {mainExtra}
        </>
      }
      aside={
        <>
          <Container>
            <fieldset className="flex flex-col gap-0.5" disabled={!canSave}>
              <StatusProperty
                value={values.status}
                options={STATUSES}
                onChange={(status) => onChange({ ...values, status })}
              />
              <DateProperty
                id="publishedAt"
                label={m.published_at()}
                value={values.publishedAt}
                hint={`${m.only_published_dated_pages_are_served_on_the()} ${m.your_local_time_a_published_page_with_no()}`}
                disabled={!canSave}
                onChange={(publishedAt) => onChange({ ...values, publishedAt })}
              />
            </fieldset>
          </Container>
        </>
      }
    />
  )
}
