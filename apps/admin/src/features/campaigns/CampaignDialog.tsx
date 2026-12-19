import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Hint,
  Input,
  Label,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { Campaign } from "./CampaignsPage"

/** Mirrors `campaignFields` in packages/contract/src/admin/emailCampaigns.ts; the API validates again. */
export const CAMPAIGN_NAME_MAX = 200
export const CAMPAIGN_SUBJECT_MAX = 200
export const CAMPAIGN_BODY_MAX = 100_000

function fieldError(value: string, max: number, label: string): string | undefined {
  const text = value.trim()
  if (text.length === 0) return `${label} is required.`
  if (text.length > max) return `${label} must be at most ${max} characters.`
  return undefined
}

export function CampaignDialog({
  campaign,
  onClose,
}: {
  campaign: Campaign | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(campaign?.name ?? "")
  const [subject, setSubject] = useState(campaign?.subject ?? "")
  const [body, setBody] = useState(campaign?.body ?? "")
  const [touched, setTouched] = useState({ name: false, subject: false, body: false })
  const [submitted, setSubmitted] = useState(false)
  const errors = {
    name: fieldError(name, CAMPAIGN_NAME_MAX, "Name"),
    subject: fieldError(subject, CAMPAIGN_SUBJECT_MAX, "Subject"),
    body: fieldError(body, CAMPAIGN_BODY_MAX, "Body"),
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
          })
        : rpc.admin.campaigns.create({
            name: name.trim(),
            subject: subject.trim(),
            body: body.trim(),
          }),
    onSuccess: () => {
      toast.success(campaign ? "Campaign saved" : "Campaign created")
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
    <FocusModal open onOpenChange={(next) => (next ? undefined : onClose())}>
      <FocusModalContent>
        <form onSubmit={submit} noValidate>
          <FocusModalHeader>
            <FocusModalTitle>{campaign ? "Edit campaign" : "New campaign"}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody className="flex flex-col gap-3">
            {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
            <div className="flex flex-col gap-1">
              <Label htmlFor="campaign-name">Name</Label>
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
              ) : null}
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="campaign-subject">Subject</Label>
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
              <Label htmlFor="campaign-body">Body</Label>
              <Textarea
                id="campaign-body"
                rows={8}
                maxLength={CAMPAIGN_BODY_MAX}
                value={body}
                aria-invalid={shown.body ? true : undefined}
                aria-describedby={shown.body ? "campaign-body-error" : undefined}
                onChange={(event) => setBody(event.target.value)}
                onBlur={() => setTouched((prev) => ({ ...prev, body: true }))}
              />
              {shown.body ? (
                <Hint id="campaign-body-error" variant="error" role="alert">
                  {shown.body}
                </Hint>
              ) : null}
            </div>
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={save.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button type="submit" isLoading={save.isPending} disabled={!valid}>
              Save
            </Button>
          </FocusModalFooter>
        </form>
      </FocusModalContent>
    </FocusModal>
  )
}
