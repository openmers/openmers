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
  Switch,
} from "@openmers/ui"
import { type FormEvent, type ReactNode, useState } from "react"
import { MediaPicker } from "../../components/MediaPicker"
import { firstLanguage, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { type ChannelOption, ChannelsField } from "../channels/ChannelsField"
import { PageColumns } from "../shell/PageColumns"
import { PostSeoFields, PostTranslationFields } from "./PostTranslationFields"
import type { CoverMediaOption, PostErrors, PostFormValues, PostStatus } from "./postsForm"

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
            <fieldset className="flex flex-col gap-3" disabled={!canSave}>
              <div className="flex flex-col gap-1">
                <Label htmlFor="status">{m.status()}</Label>
                <Select
                  value={values.status}
                  onValueChange={(status) => onChange({ ...values, status: status as PostStatus })}
                >
                  <SelectTrigger id="status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">{m.draft()}</SelectItem>
                    <SelectItem value="published">{m.published()}</SelectItem>
                  </SelectContent>
                </Select>
                <Hint>{m.only_published_dated_posts_are_served_on_the()}</Hint>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="publishedAt">{m.publish_at()}</Label>
                <Input
                  id="publishedAt"
                  type="datetime-local"
                  value={values.publishedAt}
                  onChange={(event) => onChange({ ...values, publishedAt: event.target.value })}
                />
                <Hint>{m.your_local_time_a_future_date_schedules_the()}</Hint>
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="authorName">{m.author()}</Label>
                <Input
                  id="authorName"
                  value={values.authorName}
                  onChange={(event) => onChange({ ...values, authorName: event.target.value })}
                />
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="commentsEnabled"
                  aria-label={m.allow_comments()}
                  checked={values.commentsEnabled}
                  onCheckedChange={(commentsEnabled) => onChange({ ...values, commentsEnabled })}
                />
                <Label htmlFor="commentsEnabled">{m.allow_comments()}</Label>
              </div>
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
