import { Alert, Button, Heading, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { StockOrderDetails } from "./StockOrderDetails"
import { StockOrderLines } from "./StockOrderLines"
import { detailsOf, linesOf, type StockOrder, toDetails, toItems } from "./stockOrderForm"
import { useStockOrderSaved } from "./useStockOrderSaved"

/** Details of the order; its lines too while it is a draft. */
export function StockOrderEdit({ order, canWrite }: { order: StockOrder; canWrite: boolean }) {
  const saved = useStockOrderSaved()
  const draft = order.status === "draft"
  const editable = canWrite && (draft || order.status === "open")
  const [details, setDetails] = useState(() => detailsOf(order))
  const [lines, setLines] = useState(() => linesOf(order))
  const items = draft ? toItems(lines, order.currency) : undefined
  const save = useMutation({
    mutationFn: () =>
      rpc.admin.stockOrders.update({
        id: order.id,
        version: order.version,
        ...toDetails(details),
        ...(items ? { items } : {}),
      }),
    onSuccess: async () => {
      toast.success(m.saved_2())
      await saved()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (items !== null) save.mutate()
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Heading level="h3">{draft ? m.products_and_details() : m.details()}</Heading>
      {save.error ? <Alert variant="error">{toApiError(save.error).message}</Alert> : null}
      {draft ? (
        <fieldset disabled={!editable} className="contents">
          <StockOrderLines lines={lines} currency={order.currency} onChange={setLines} />
        </fieldset>
      ) : null}
      <StockOrderDetails values={details} disabled={!editable} onChange={setDetails} />
      {editable ? (
        <div>
          <Button type="submit" isLoading={save.isPending} disabled={items === null}>
            {m.save()}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
