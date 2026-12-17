import {
  Alert,
  Button,
  FocusModal,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalDescription,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  Input,
  Label,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { Campaign } from "./CampaignsPage"

export function DuplicateButton({ campaign }: { campaign: Campaign }) {
  const queryClient = useQueryClient()
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.campaigns.duplicate({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success("Draft copy created")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={duplicate.isPending}
      onClick={() => duplicate.mutate()}
    >
      Duplicate
    </Button>
  )
}

export function QueueButton({ campaign }: { campaign: Campaign }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const preview = useQuery({
    ...rpc.admin.campaigns.preview.queryOptions({ input: { publicId: campaign.publicId } }),
    enabled: open,
  })
  const queue = useMutation({
    mutationFn: () => rpc.admin.campaigns.queue({ publicId: campaign.publicId }),
    onSuccess: (result) => {
      toast.success(`Queued for ${result.queued} recipient(s)`)
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  return (
    <>
      <Button
        type="button"
        size="small"
        variant="secondary"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        Queue send
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Queue campaign</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              This queues one outbox message per customer with marketing consent for “
              {campaign.name}
              ”. Sending is not performed yet.
            </FocusModalDescription>
            {preview.isPending ? (
              <p className="mt-3 text-sm text-muted-foreground">Loading recipients…</p>
            ) : preview.error ? (
              <Alert variant="error" className="mt-3">
                {toApiError(preview.error).message}
              </Alert>
            ) : preview.data ? (
              <div className="mt-3 flex flex-col gap-1 text-sm">
                <p className="font-medium">
                  {preview.data.count} recipient(s) will receive this email.
                </p>
                {preview.data.sample.length > 0 ? (
                  <ul className="list-disc pl-5 text-muted-foreground">
                    {preview.data.sample.map((email) => (
                      <li key={email}>{email}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {error ? (
              <Alert variant="error" className="mt-3">
                {error}
              </Alert>
            ) : null}
          </FocusModalBody>
          <FocusModalFooter>
            <FocusModalClose asChild>
              <Button type="button" variant="secondary" disabled={queue.isPending}>
                Cancel
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={queue.isPending}
              disabled={!preview.data || preview.data.count === 0}
              onClick={() => queue.mutate()}
            >
              Queue send
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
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
  const valid = name.trim().length > 0 && subject.trim().length > 0 && body.trim().length > 0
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
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="campaign-subject">Subject</Label>
              <Input
                id="campaign-subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="campaign-body">Body</Label>
              <Textarea
                id="campaign-body"
                rows={8}
                value={body}
                onChange={(event) => setBody(event.target.value)}
              />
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
