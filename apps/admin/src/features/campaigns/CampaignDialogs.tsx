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
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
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
