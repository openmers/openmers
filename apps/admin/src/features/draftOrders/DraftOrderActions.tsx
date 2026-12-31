import { Alert, Button, Hint, Input, Label, prompt, toast } from "@openmers/ui"
import { Copy, Plus, Send, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { type DraftOrder, missingLabels } from "./draftOrderForm"

/** Send the payment link, order it here by hand, or delete the draft. */
export function DraftOrderActions({ draft }: { draft: DraftOrder }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [message, setMessage] = useState("")
  const [method, setMethod] = useState("")
  const methods = useQuery(rpc.admin.orders.createOptions.queryOptions()).data?.paymentMethods ?? []
  const chosen = method || methods[0]?.code || ""
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })

  const send = useMutation({
    mutationFn: () =>
      rpc.admin.draftOrders.send({ id: draft.id, message: message.trim() || undefined }),
    onSuccess: async () => {
      toast.success(m.payment_link_sent())
      setMessage("")
      await refresh()
    },
  })
  const complete = useMutation({
    mutationFn: () =>
      rpc.admin.draftOrders.complete({
        id: draft.id,
        version: draft.version,
        paymentMethod: chosen,
      }),
    onSuccess: async (result) => {
      void queryClient.invalidateQueries({ queryKey: rpc.admin.orders.key() })
      void queryClient.invalidateQueries({ queryKey: rpc.admin.payments.key() })
      toast.success(
        result.order ? m.order_created({ number: result.order.number }) : m.waiting_for_payment(),
      )
      await refresh()
    },
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.draftOrders.delete({ id: draft.id, version: draft.version }),
    onSuccess: async () => {
      toast.success(m.draft_deleted())
      await navigate({ to: "/orders/drafts" })
      await refresh()
    },
  })
  const failed = send.error ?? complete.error ?? remove.error
  const busy = send.isPending || complete.isPending || remove.isPending
  const { link } = draft

  return (
    <div className="flex flex-col gap-4">
      {failed ? <Alert variant="error">{toApiError(failed).message}</Alert> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor="draft-message">{m.message_in_the_e_mail_optional()}</Label>
          <Input
            id="draft-message"
            className="sm:w-72"
            maxLength={2000}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        </div>
        <Button
          type="button"
          isLoading={send.isPending}
          disabled={busy || !draft.email || draft.missing === "price" || !link}
          onClick={async () => {
            const ok = await prompt({
              title: m.send_the_payment_link(),
              description: m.an_e_mail_goes_to({ email: draft.email ?? "" }),
              confirmText: m.send(),
            })
            if (ok) send.mutate()
          }}
        >
          <Send aria-hidden />
          {m.send_payment_link()}
        </Button>
        {link ? (
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link)
              toast.success(m.link_copied())
            }}
          >
            <Copy aria-hidden />
            {m.copy_link()}
          </Button>
        ) : null}
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={async () => {
            const ok = await prompt({
              title: m.delete_5({ number: draft.number }),
              description: m.its_payment_link_stops_working(),
              confirmText: m.delete(),
            })
            if (ok) remove.mutate()
          }}
        >
          <Trash2 aria-hidden />
          {m.delete()}
        </Button>
      </div>
      {methods.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2">
          <ChoiceField
            id="draft-payment"
            label={m.order_it_here_paid_by()}
            value={chosen}
            options={methods.map((item) => ({ value: item.code, label: item.name }))}
            disabled={busy}
            onChange={setMethod}
          />
          <Button
            type="button"
            variant="secondary"
            isLoading={complete.isPending}
            disabled={busy || draft.missing !== null || !chosen}
            onClick={() => complete.mutate()}
          >
            <Plus aria-hidden />
            {m.create_order()}
          </Button>
        </div>
      ) : null}
      {draft.missing ? <Hint>{missingLabels[draft.missing]}</Hint> : null}
    </div>
  )
}
