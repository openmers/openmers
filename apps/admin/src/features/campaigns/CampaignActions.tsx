import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { Campaign } from "./CampaignsPage"

type Props = { campaign: Campaign }

export function TestButton({ campaign }: Props) {
  const test = useMutation({
    mutationFn: () => rpc.admin.campaigns.testSend({ publicId: campaign.publicId }),
    onSuccess: (result) =>
      result.status === "sent"
        ? toast.success(m.test_sent_to_your_own_address())
        : toast.error(result.error ?? m.the_test_could_not_be_sent()),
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
      {m.send_me_a_test()}
    </Button>
  )
}

export function DeleteButton({ campaign }: Props) {
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.campaigns.delete({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success(m.draft_deleted())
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
          title: m.delete_2({ name: campaign.name }),
          description: m.the_draft_is_gone_for_good(),
          confirmText: m.delete(),
        })
        if (ok) remove.mutate()
      }}
    >
      {m.delete()}
    </Button>
  )
}

export function StopButton({ campaign }: Props) {
  const scheduled = campaign.status === "scheduled"
  const queryClient = useQueryClient()
  const stop = useMutation({
    mutationFn: () => rpc.admin.campaigns.stop({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success(scheduled ? m.the_campaign_is_a_draft_again() : m.campaign_stopped())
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
          title: scheduled
            ? m.unschedule({ name: campaign.name })
            : m.stop({ name: campaign.name }),
          description: scheduled
            ? m.nothing_is_sent_and_it_becomes_a_draft()
            : m.customers_who_have_not_been_mailed_yet_get(),
          confirmText: scheduled ? m.unschedule_2() : m.stop_2(),
        })
        if (ok) stop.mutate()
      }}
    >
      {scheduled ? m.unschedule_2() : m.stop_2()}
    </Button>
  )
}

export function DuplicateButton({ campaign }: Props) {
  const queryClient = useQueryClient()
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.campaigns.duplicate({ publicId: campaign.publicId }),
    onSuccess: () => {
      toast.success(m.draft_copy_created())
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
      {m.duplicate()}
    </Button>
  )
}
