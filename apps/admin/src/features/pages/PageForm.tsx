import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { PageSeoFields } from "./PageSeoFields"
import { PageTranslationFields } from "./PageTranslationFields"
import type { PageErrors, PageFormValues, PageStatus } from "./pagesForm"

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
  header,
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
  /** Main-column content above the form card (page title and actions). */
  header?: ReactNode
  /** Main-column cards below the form card. */
  mainExtra?: ReactNode
  children?: ReactNode
}) {
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSubmit()
  }

  return (
    <PageColumns
      main={
        <>
          {header}
          <Container>
            <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
              {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                <PageTranslationFields
                  values={values}
                  errors={errors}
                  onChange={onChange}
                  lang={lang}
                  onLangChange={setLang}
                />
              </fieldset>

              {channels ? (
                <ChannelsField
                  channels={channels}
                  value={channelIds}
                  noun={m.page_2()}
                  disabled={!canSave}
                  onChange={onChannelChange}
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
          </Container>
          {mainExtra}
        </>
      }
      aside={
        <>
          <Container>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <div className="flex flex-col gap-1">
                <Label htmlFor="status">{m.status()}</Label>
                <Select
                  value={values.status}
                  onValueChange={(status) => onChange({ ...values, status: status as PageStatus })}
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">{m.draft()}</SelectItem>
                    <SelectItem value="published">{m.published()}</SelectItem>
                  </SelectContent>
                </Select>
                <Hint>{m.only_published_dated_pages_are_served_on_the()}</Hint>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="publishedAt">{m.published_at()}</Label>
                <Input
                  id="publishedAt"
                  type="datetime-local"
                  value={values.publishedAt}
                  onChange={(event) => onChange({ ...values, publishedAt: event.target.value })}
                />
                <Hint>{m.your_local_time_a_published_page_with_no()}</Hint>
              </div>
            </fieldset>
          </Container>
          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.seo()}</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <PageSeoFields values={values} onChange={onChange} lang={lang} />
            </fieldset>
          </Container>
        </>
      }
    />
  )
}
