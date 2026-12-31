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
import { Send } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"
import type { Campaign } from "./CampaignsPage"

const GOES_TO = {
  email: m.goes_to_who_agreed_to_marketing_e_mail,
  whatsapp: m.wa_goes_to,
  sms: m.sms_goes_to,
}

/** Shows who will get the campaign, then sends it to all of them. */
export function QueueButton({ campaign, disabled }: { campaign: Campaign; disabled: boolean }) {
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
      toast.success(
        at ? m.campaign_scheduled() : m.sending_to_customer_s({ queued: result.queued }),
      )
      void queryClient.invalidateQueries({ queryKey: rpc.admin.campaigns.key() })
      setOpen(false)
    },
    onError: (failure) => setError(toApiError(failure).message),
  })

  const chat = campaign.channel !== "email"
  const whom = {
    name: campaign.name,
    detail: campaign.group
      ? m.the_customers_in({ name: campaign.group.name ?? m.a_deleted_group_2() })
      : m.every_customer_of_this_shop(),
  }
  return (
    <>
      <Button
        type="button"
        disabled={disabled}
        title={disabled ? m.save_your_changes_first() : undefined}
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
      >
        <Send aria-hidden />
        {m.send()}
      </Button>
      <FocusModal open={open} onOpenChange={setOpen}>
        <FocusModalContent>
          <FocusModalHeader>
            <FocusModalTitle>{m.send_campaign()}</FocusModalTitle>
          </FocusModalHeader>
          <FocusModalBody>
            <FocusModalDescription>{GOES_TO[campaign.channel](whom)}</FocusModalDescription>
            {preview.isPending ? (
              <p className="mt-3 text-sm text-muted-foreground">{m.loading_recipients()}</p>
            ) : preview.error ? (
              <Alert variant="error" className="mt-3">
                {toApiError(preview.error).message}
              </Alert>
            ) : preview.data ? (
              <div className="mt-3 flex flex-col gap-1 text-sm">
                <p className="font-medium">
                  {chat
                    ? m.wa_will_receive({ count: preview.data.count })
                    : m.recipient_s_will_receive_this_email({ count: preview.data.count })}
                </p>
                {preview.data.sample.length > 0 ? (
                  <ul className="list-disc ps-5 text-muted-foreground">
                    {preview.data.sample.map((email) => (
                      <li key={email}>{email}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <div className="mt-4 flex max-w-xs flex-col gap-1">
              <Label htmlFor="campaign-when">{m.send_later_leave_empty_to_send_now()}</Label>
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
                {m.cancel()}
              </Button>
            </FocusModalClose>
            <Button
              type="button"
              isLoading={queue.isPending}
              disabled={!preview.data || preview.data.count === 0}
              onClick={() => queue.mutate()}
            >
              {at ? m.schedule() : m.send()}
            </Button>
          </FocusModalFooter>
        </FocusModalContent>
      </FocusModal>
    </>
  )
}
