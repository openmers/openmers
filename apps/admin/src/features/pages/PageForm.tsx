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
                  noun="page"
                  disabled={!canSave}
                  onChange={onChannelChange}
                />
              ) : null}

              <div className="flex items-center justify-end gap-2">
                {children}
                {canSave ? (
                  <Button type="submit" isLoading={pending}>
                    {mode === "create" ? "Create" : "Save"}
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
                <Label htmlFor="status">Status</Label>
                <Select
                  value={values.status}
                  onValueChange={(status) => onChange({ ...values, status: status as PageStatus })}
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
                <Hint>Only published, dated pages are served on the storefront.</Hint>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="publishedAt">Published at</Label>
                <Input
                  id="publishedAt"
                  type="datetime-local"
                  value={values.publishedAt}
                  onChange={(event) => onChange({ ...values, publishedAt: event.target.value })}
                />
                <Hint>Your local time. A published page with no date is stamped on save.</Hint>
              </div>
            </fieldset>
          </Container>
          <Container className="flex flex-col gap-3">
            <Heading level="h2">SEO</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <PageSeoFields values={values} onChange={onChange} lang={lang} />
            </fieldset>
          </Container>
        </>
      }
    />
  )
}
