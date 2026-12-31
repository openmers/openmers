import { Button, toast } from "@openmers/ui"
import { Plus, Printer, Trash2, Truck } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { printHtml } from "../../lib/printHtml"
import { m } from "../../paraglide/messages.js"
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
  const printPicks = useMutation({
    mutationFn: (orderIds: string[]) => rpc.admin.documents.pickList({ orderIds }),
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
        <Printer aria-hidden />
        {m.print_packing_slips({ count })}
      </Button>
      <Button
        type="button"
        size="small"
        variant="secondary"
        disabled={disabled || printPicks.isPending}
        onClick={() => printPicks.mutate(ids)}
      >
        <Printer aria-hidden />
        {m.print_pick_list()}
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
            <Truck aria-hidden />
            {m.ship({ count })}
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setSending({ mode: "deliver", orders })}
          >
            <Truck aria-hidden />
            {m.mark_as_delivered()}
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setTagAction("add")}
          >
            <Plus aria-hidden />
            {m.add_tag_2({ count })}
          </Button>
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={disabled}
            onClick={() => setTagAction("remove")}
          >
            <Trash2 aria-hidden />
            {m.remove_tag()}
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
