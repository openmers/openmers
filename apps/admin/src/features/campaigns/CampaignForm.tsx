import { Alert, Button, Container, Heading, Hint, Input, Label, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { RichTextEditor } from "../../components/RichTextEditor"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AudienceField } from "./AudienceField"
import type { Campaign } from "./CampaignsPage"
import { MailPreview } from "./MailPreview"
import type { MailTemplate } from "./mailTemplates"

/** Mirrors `campaignFields` in packages/contract/src/admin/emailCampaigns.ts; the API validates again. */
export const CAMPAIGN_NAME_MAX = 200
export const CAMPAIGN_SUBJECT_MAX = 200
export const CAMPAIGN_BODY_MAX = 100_000

function fieldError(value: string, max: number, label: string): string | undefined {
  const text = value.trim()
  if (text.length === 0) return m.is_required({ label })
  if (text.length > max) return m.must_be_at_most_characters({ label, max })
  return undefined
}

/** Takes the place of the list: the editor's own link and image windows do not work inside a modal. */
export function CampaignForm({
  campaign,
  template,
  group: startGroup,
  onClose,
}: {
  campaign: Campaign | null
  /** What a new campaign starts from. */
  template?: MailTemplate
  /** Customer group a new campaign is for. */
  group?: string
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(campaign?.name ?? "")
  const [subject, setSubject] = useState(campaign?.subject ?? template?.subject ?? "")
  const [body, setBody] = useState(campaign?.body ?? template?.body ?? "")
  const [group, setGroup] = useState(campaign ? (campaign.group?.id ?? null) : (startGroup ?? null))
  const [touched, setTouched] = useState({ name: false, subject: false, body: false })
  const [submitted, setSubmitted] = useState(false)
  const errors = {
    name: fieldError(name, CAMPAIGN_NAME_MAX, m.name()),
    subject: fieldError(subject, CAMPAIGN_SUBJECT_MAX, m.subject()),
    body: fieldError(body, CAMPAIGN_BODY_MAX, m.body()),
  }
  const required = {
    name: name.trim().length === 0,
    subject: subject.trim().length === 0,
    body: body.trim().length === 0,
  }
  const shown = {
    name: errors.name && (!required.name || touched.name || submitted) ? errors.name : undefined,
    subject:
      errors.subject && (!required.subject || touched.subject || submitted)
        ? errors.subject
        : undefined,
    body: errors.body && (!required.body || touched.body || submitted) ? errors.body : undefined,
  }
  const valid = !errors.name && !errors.subject && !errors.body
  const save = useMutation({
    mutationFn: () =>
      campaign
        ? rpc.admin.campaigns.update({
            publicId: campaign.publicId,
            name: name.trim(),
            subject: subject.trim(),
            body: body.trim(),
            group,
          })
        : rpc.admin.campaigns.create({
            name: name.trim(),
            subject: subject.trim(),
            body: body.trim(),
            group,
          }),
    onSuccess: () => {
      toast.success(campaign ? m.campaign_saved() : m.campaign_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
      onClose()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    if (valid) save.mutate()
  }

  return (
    <Container>
      <form onSubmit={submit} noValidate className="flex flex-col gap-3">
        <Heading level="h2">{campaign ? m.edit_campaign() : m.new_campaign()}</Heading>
        {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
        <div className="flex flex-col gap-1">
          <Label htmlFor="campaign-name">{m.name()}</Label>
          <Input
            id="campaign-name"
            maxLength={CAMPAIGN_NAME_MAX}
            value={name}
            aria-invalid={shown.name ? true : undefined}
            aria-describedby={shown.name ? "campaign-name-error" : undefined}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
          />
          {shown.name ? (
            <Hint id="campaign-name-error" variant="error" role="alert">
              {shown.name}
            </Hint>
          ) : (
            <Hint>{m.not_shown_in_the_e_mail_it_names()}</Hint>
          )}
        </div>
        <AudienceField value={group} onChange={setGroup} />
        <div className="flex flex-col gap-1">
          <Label htmlFor="campaign-subject">{m.subject()}</Label>
          <Input
            id="campaign-subject"
            maxLength={CAMPAIGN_SUBJECT_MAX}
            value={subject}
            aria-invalid={shown.subject ? true : undefined}
            aria-describedby={shown.subject ? "campaign-subject-error" : undefined}
            onChange={(event) => setSubject(event.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, subject: true }))}
          />
          {shown.subject ? (
            <Hint id="campaign-subject-error" variant="error" role="alert">
              {shown.subject}
            </Hint>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <Label>{m.body()}</Label>
          <RichTextEditor value={body} placeholder={m.write_your_e_mail()} onChange={setBody} />
          <Hint>{m.your_logo_address_and_an_unsubscribe_link_are_2()}</Hint>
          {shown.body ? (
            <Hint id="campaign-body-error" variant="error" role="alert">
              {shown.body}
            </Hint>
          ) : null}
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" disabled={save.isPending} onClick={onClose}>
            {m.cancel()}
          </Button>
          <MailPreview subject={subject} body={body} />
          <Button type="submit" isLoading={save.isPending} disabled={!valid}>
            {m.save()}
          </Button>
        </div>
      </form>
    </Container>
  )
}
