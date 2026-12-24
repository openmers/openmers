import { Button, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { printHtml } from "../../lib/printHtml"
import { type OrderBulkTagAction, OrderBulkTagDialog } from "./OrderBulkTagDialog"
import { OrderSendDialog, type SendMode } from "./OrderSendDialog"
import type { OrderRow } from "./orderColumns"

const MAX_BATCH = 50

/** What can be done with the ticked orders of the list; at most one page of them. */
export function OrderBulkActions({
  orders,
  canWrite,
  onDone,
}: {
  orders: OrderRow[]
  canWrite: boolean
  onDone: () => void
}) {
  const [tagAction, setTagAction] = useState<OrderBulkTagAction | null>(null)
  // the ticked rows as they were: the list may reload while the dialog is open
  const [sending, setSending] = useState<{ mode: SendMode; orders: OrderRow[] } | null>(null)
  const printSlips = useMutation({
    mutationFn: (orderIds: string[]) => rpc.admin.documents.batch({ orderIds }),
    onSuccess: (document) => printHtml(document.html),
    onError: (error) => toast.error(toApiError(error).message),
  })
  const ids = orders.map((order) => order.id)
  const disabled = ids.length === 0 || ids.length > MAX_BATCH
  const count = ids.length > 0 ? ` (${ids.length})` : ""

  return (
    <>
      <Button
        type="button"
        size="small"
        disabled={disabled || printSlips.isPending}
        onClick={() => printSlips.mutate(ids)}
      >
        Print packing slips{count}
      </Button>
      {canWrite ? (
        <>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setSending({ mode: "ship", orders })}
          >
            Ship{count}
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setSending({ mode: "deliver", orders })}
          >
            Mark as delivered
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setTagAction("add")}
          >
            Add tag{count}
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setTagAction("remove")}
          >
            Remove tag
          </Button>
        </>
      ) : null}
      <OrderBulkTagDialog
        action={tagAction}
        orderIds={ids}
        onClose={() => setTagAction(null)}
        onDone={onDone}
      />
      {sending ? (
        <OrderSendDialog
          {...sending}
          onClose={() => setSending(null)}
          onDone={() => {
            setSending(null)
            onDone()
          }}
        />
      ) : null}
    </>
  )
}
