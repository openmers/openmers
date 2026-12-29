import { Button, prompt, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { Campaign } from "./CampaignsPage"

type Props = { campaign: Campaign }

export function TestButton({ campaign, disabled }: Props & { disabled: boolean }) {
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
      variant="secondary"
      disabled={disabled}
      title={disabled ? m.save_your_changes_first() : undefined}
      isLoading={test.isPending}
      onClick={() => test.mutate()}
    >
      {m.send_me_a_test()}
    </Button>
  )
}

export function DeleteButton({ campaign }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => rpc.admin.campaigns.delete({ publicId: campaign.publicId }),
    onSuccess: async () => {
      toast.success(m.draft_deleted())
      await navigate({ to: "/campaigns", ignoreBlocker: true })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      variant="danger"
      className="me-auto"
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
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const duplicate = useMutation({
    mutationFn: () => rpc.admin.campaigns.duplicate({ publicId: campaign.publicId }),
    onSuccess: async ({ publicId }) => {
      toast.success(m.draft_copy_created())
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
      await navigate({ to: "/campaigns/$campaignId", params: { campaignId: publicId } })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  return (
    <Button
      type="button"
      variant="secondary"
      isLoading={duplicate.isPending}
      onClick={() => duplicate.mutate()}
    >
      {m.duplicate()}
    </Button>
  )
}
