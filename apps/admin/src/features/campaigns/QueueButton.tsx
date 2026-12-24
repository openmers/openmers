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
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { dateMs } from "../../lib/dateInput"
import type { Campaign } from "./CampaignsPage"

/** Shows who will get the campaign, then sends it to all of them. */
export function QueueButton({ campaign }: { campaign: Campaign }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [when, setWhen] = useState("")
  const at = dateMs(when) ?? undefined
  const preview = useQuery({
    ...rpc.admin.campaigns.preview.queryOptions({ input: { publicId: campaign.publicId } }),
    enabled: open,
  })
  const queue = useMutation({
    mutationFn: () => rpc.admin.campaigns.queue({ publicId: campaign.publicId, at }),
    onSuccess: (result) => {
      toast.success(at ? "Campaign scheduled" : `Sending to ${result.queued} customer(s)`)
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
        Send
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>Send campaign</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>
              “{campaign.name}” goes to{" "}
              {campaign.group
                ? `the customers in “${campaign.group.name ?? "a deleted group"}”`
                : "every customer of this shop"}{" "}
              who agreed to marketing e-mail. A large list takes a while and can be stopped, but a
              mail that has gone out cannot be taken back.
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
            <div className="mt-4 flex max-w-xs flex-col gap-1">
              <Label htmlFor="campaign-when">Send later (leave empty to send now)</Label>
              <Input
                id="campaign-when"
                type="datetime-local"
                value={when}
                onChange={(event) => setWhen(event.target.value)}
              />
            </div>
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
              {at ? "Schedule" : "Send"}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
