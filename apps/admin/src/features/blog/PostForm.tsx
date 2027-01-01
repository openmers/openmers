import {
  Alert,
  Button,
  Container,
  Heading,
  Hint,
  Input,
  Label,
  PropertyRow,
  Switch,
} from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { MediaPicker } from "../../components/MediaPicker"
import { DateProperty, StatusProperty, TextProperty } from "../../components/PropertyFields"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { PostSeoFields, PostTranslationFields } from "./PostTranslationFields"
import type { CoverMediaOption, PostErrors, PostFormValues } from "./postsForm"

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
  media,
  queryError,
  onChange,
  onChannelChange,
  onTagChange,
  onSubmit,
  header,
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
  /** Latest public images; `undefined` hides the cover field (no media permission). */
  media?: CoverMediaOption[]
  /** Failed required-query message; blocks submit while set. */
  queryError?: string
  onChange: (values: PostFormValues) => void
  onChannelChange: (channelIds: string[]) => void
  onTagChange: (tagIds: string[]) => void
  onSubmit: () => void
  /** Main-column content above the form card (page title and actions). */
  header?: ReactNode
  /** Main-column cards below the form card. */
  mainExtra?: ReactNode
  children?: ReactNode
}) {
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [lang, setLang] = useState(() => firstLanguage(values.translations, languages))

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
          {header}
          <Container>
            <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
              {queryError ? <Alert variant="error">{queryError}</Alert> : null}
              {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
              <fieldset className="flex flex-col gap-3" disabled={!canSave}>
                {media ? (
                  <MediaPicker
                    id="coverMediaId"
                    label={m.cover_image()}
                    value={values.coverMediaId}
                    options={media}
                    noneLabel={m.no_cover()}
                    hint={m.the_latest_library_images_of_this_channel()}
                    canUpload={can("media:write")}
                    onChange={(coverMediaId) => onChange({ ...values, coverMediaId })}
                  />
                ) : null}

                <PostTranslationFields
                  values={values}
                  errors={errors}
                  onChange={onChange}
                  lang={lang}
                  onLangChange={setLang}
                />

                {tags ? (
                  <div className="flex flex-col gap-1">
                    <Label>{m.tags()}</Label>
                    <div className="flex flex-wrap gap-2">
                      {tags.length === 0 ? (
                        <Hint>{m.no_tags_yet()}</Hint>
                      ) : (
                        tags.map((tag) => (
                          <label key={tag.publicId} className="flex items-center gap-1 text-sm">
                            <input
                              type="checkbox"
                              checked={tagIds.includes(tag.publicId)}
                              onChange={() => toggleTag(tag.publicId)}
                            />
                            {tag.name || tag.publicId}
                          </label>
                        ))
                      )}
                    </div>
                  </div>
                ) : null}
              </fieldset>

              {channels ? (
                <ChannelsField
                  channels={channels}
                  value={channelIds}
                  noun={m.post_2()}
                  disabled={!canSave}
                  onChange={onChannelChange}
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
          </Container>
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
          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.seo()}</Heading>
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <div className="flex flex-col gap-1">
                <Label htmlFor="robots">{m.robots()}</Label>
                <Input
                  id="robots"
                  value={values.robots}
                  placeholder="noindex, nofollow"
                  onChange={(event) => onChange({ ...values, robots: event.target.value })}
                />
              </div>
              <PostSeoFields values={values} onChange={onChange} lang={lang} />
            </fieldset>
          </Container>
        </>
      }
    />
  )
}
