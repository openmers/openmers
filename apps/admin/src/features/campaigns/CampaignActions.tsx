import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import type { Campaign } from "./CampaignsPage"

type Props = { campaign: Campaign }

export function TestButton({ campaign }: Props) {
  const test = useMutation({
    mutationFn: () => rpc.admin.campaigns.testSend({ publicId: campaign.publicId }),
    onSuccess: (result) =>
      result.status === "sent"
        ? toast.success("Test sent to your own address")
        : toast.error(result.error ?? "The test could not be sent"),
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={test.isPending}
      onClick={() => test.mutate()}
    >
      Send me a test
    </Button>
  )
}

export function DeleteButton({ campaign }: Props) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.campaigns.delete({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success("Draft deleted")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={remove.isPending}
      onClick={async () => {
        const ok = await prompt({
          title: `Delete “${campaign.name}”?`,
          description: "The draft is gone for good.",
          confirmText: "Delete",
        })
        if (ok) remove.mutate()
      }}
    >
      Delete
    </Button>
  )
}

export function StopButton({ campaign }: Props) {
  const scheduled = campaign.status === "scheduled"
  const queryClient = useQueryClient()
  const stop = useMutation({
    mutationFn: () => rpc.admin.campaigns.stop({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success(scheduled ? "The campaign is a draft again" : "Campaign stopped")
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={stop.isPending}
      onClick={async () => {
        const ok = await prompt({
          title: scheduled ? `Unschedule “${campaign.name}”?` : `Stop “${campaign.name}”?`,
          description: scheduled
            ? "Nothing is sent, and it becomes a draft again."
            : "Customers who have not been mailed yet get nothing. It cannot be started again.",
          confirmText: scheduled ? "Unschedule" : "Stop",
        })
        if (ok) stop.mutate()
      }}
    >
      {scheduled ? "Unschedule" : "Stop"}
    </Button>
  )
}

export function DuplicateButton({ campaign }: Props) {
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
