import { Alert, Button, Hint, Input, Label, prompt, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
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
      toast.success("Payment link sent")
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
      toast.success(result.order ? `Order ${result.order.number} created` : "Waiting for payment")
      await refresh()
    },
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.draftOrders.delete({ id: draft.id, version: draft.version }),
    onSuccess: async () => {
      toast.success("Draft deleted")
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
          <Label htmlFor="draft-message">Message in the e-mail (optional)</Label>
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
              title: "Send the payment link?",
              description: `An e-mail goes to ${draft.email}.`,
              confirmText: "Send",
            })
            if (ok) send.mutate()
          }}
        >
          Send payment link
        </Button>
        {link ? (
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard.writeText(link)
              toast.success("Link copied")
            }}
          >
            Copy link
          </Button>
        ) : null}
        <Button
          type="button"
          variant="danger"
          disabled={busy}
          onClick={async () => {
            const ok = await prompt({
              title: `Delete ${draft.number}?`,
              description: "Its payment link stops working.",
              confirmText: "Delete",
            })
            if (ok) remove.mutate()
          }}
        >
          Delete
        </Button>
      </div>
      {methods.length > 0 ? (
        <div className="flex flex-wrap items-end gap-2">
          <ChoiceField
            id="draft-payment"
            label="Order it here, paid by"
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
            Create order
          </Button>
        </div>
      ) : null}
      {draft.missing ? <Hint>{missingLabels[draft.missing]}</Hint> : null}
    </div>
  )
}
