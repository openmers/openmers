import { Alert, Button, Checkbox, Container, Hint, Label, PropertyRow, Switch } from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { CoverImage } from "../../components/media/CoverImage"
import { DateProperty, StatusProperty, TextProperty } from "../../components/PropertyFields"
import { SearchListing } from "../../components/SearchListing"
import { useSlugs } from "../../components/SlugInput"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { pageStackClass } from "../shell/PageContainer"
import { PostTranslationFields, renameTranslation } from "./PostTranslationFields"
import type { PostErrors, PostFormValues } from "./postsForm"

const STATUSES = [
  { value: "published" as const, label: m.published(), color: "green" as const },
  { value: "draft" as const, label: m.draft(), color: "grey" as const },
]

type TagOption = { publicId: string; name: string }

/** Controlled post fields; the caller validates against the mirrored contract rules. */
export function PostForm({
  mode,
  values,
  errors,
  canSave,
  pending,
  channels,
  channelIds,
  tags,
  tagIds,
  cover,
  queryError,
  onChange,
  onChannelChange,
  onTagChange,
  onSubmit,
  heading,
  titleAction,
  mainExtra,
  children,
}: {
  mode: "create" | "edit"
  values: PostFormValues
  errors: PostErrors
  canSave: boolean
  pending: boolean
  channels?: ChannelOption[]
  channelIds: string[]
  tags?: TagOption[]
  tagIds: string[]
  /** The stored cover with its address. */
  cover?: { id: string; url: string } | null
  /** Failed required-query message; blocks submit while set. */
  queryError?: string
  onChange: (values: PostFormValues) => void
  onChannelChange: (channelIds: string[]) => void
  onTagChange: (tagIds: string[]) => void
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

  const toggleTag = (publicId: string) =>
    onTagChange(
      tagIds.includes(publicId) ? tagIds.filter((id) => id !== publicId) : [...tagIds, publicId],
    )

  return (
    <PageColumns
      main={
        <>
          <h1 className="sr-only">{heading}</h1>
          <CoverImage
            label={m.cover_image()}
            hint={m.cover_image_hint()}
            value={values.coverMediaId}
            stored={cover}
            disabled={!canSave}
            onChange={(coverMediaId) => onChange({ ...values, coverMediaId })}
          />
          <form className={pageStackClass} onSubmit={submit} noValidate>
            {queryError ? <Alert variant="error">{queryError}</Alert> : null}
            {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <PostTranslationFields
                values={values}
                errors={errors}
                onChange={onChange}
                lang={lang}
                onLangChange={setLang}
                slugs={slugs}
                titleAction={titleAction}
              />
            </fieldset>

            {tags || channels ? (
              <Container className="flex flex-col gap-4 empty:hidden">
                {tags ? (
                  <fieldset disabled={!canSave}>
                    <div className="flex flex-col gap-1">
                      <Label>{m.tags()}</Label>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {tags.length === 0 ? (
                          <Hint>{m.no_tags_yet()}</Hint>
                        ) : (
                          tags.map((tag) => (
                            // biome-ignore lint/a11y/noLabelWithoutControl: the checkbox inside is the control
                            <label key={tag.publicId} className="flex items-center gap-2 text-sm">
                              <Checkbox
                                aria-label={tag.name || tag.publicId}
                                checked={tagIds.includes(tag.publicId)}
                                onCheckedChange={() => toggleTag(tag.publicId)}
                              />
                              {tag.name || tag.publicId}
                            </label>
                          ))
                        )}
                      </div>
                    </div>
                  </fieldset>
                ) : null}
                {channels ? (
                  <ChannelsField
                    channels={channels}
                    value={channelIds}
                    noun={m.post_2()}
                    disabled={!canSave}
                    onChange={onChannelChange}
                  />
                ) : null}
              </Container>
            ) : null}
            {item ? (
              <SearchListing
                key={item.lang}
                section="blog"
                item={{ ...item, name: item.title }}
                text={item.excerpt || item.bodyMd}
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
                <Button type="submit" isLoading={pending} disabled={Boolean(queryError)}>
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
                label={m.publish_at()}
                value={values.publishedAt}
                hint={`${m.only_published_dated_posts_are_served_on_the()} ${m.your_local_time_a_future_date_schedules_the()}`}
                disabled={!canSave}
                onChange={(publishedAt) => onChange({ ...values, publishedAt })}
              />
              <TextProperty
                id="authorName"
                label={m.author()}
                value={values.authorName}
                disabled={!canSave}
                onChange={(authorName) => onChange({ ...values, authorName })}
              />
              <PropertyRow label={m.allow_comments()} htmlFor="commentsEnabled">
                <Switch
                  id="commentsEnabled"
                  checked={values.commentsEnabled}
                  onCheckedChange={(commentsEnabled) => onChange({ ...values, commentsEnabled })}
                />
              </PropertyRow>
            </fieldset>
          </Container>
        </>
      }
    />
  )
}
