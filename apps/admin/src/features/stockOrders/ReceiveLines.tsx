import {
  Alert,
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  toast,
} from "@openmers/ui"
import { Check } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { missing, type StockOrder } from "./stockOrderForm"
import { useStockOrderSaved } from "./useStockOrderSaved"

const COUNT = /^\d{1,9}$/
type Typed = Record<string, { received?: string; rejected?: string }>

/** What was ordered and what arrived; while the order is open, today's delivery is typed here. */
export function ReceiveLines({ order, canWrite }: { order: StockOrder; canWrite: boolean }) {
  const saved = useStockOrderSaved()
  const [typed, setTyped] = useState<Typed>({})
  const receiving = canWrite && order.status === "open"
  const count = (id: string, part: "received" | "rejected") => typed[id]?.[part]?.trim() || "0"
  const items = order.items.flatMap((item) => {
    const received = Number(count(item.variantId, "received"))
    const rejected = Number(count(item.variantId, "rejected"))
    return received + rejected > 0 ? [{ variantPublicId: item.variantId, received, rejected }] : []
  })
  const fits = (item: StockOrder["items"][number]) => {
    const parts = [count(item.variantId, "received"), count(item.variantId, "rejected")]
    return (
      parts.every((part) => COUNT.test(part)) &&
      Number(parts[0]) + Number(parts[1]) <= missing(item)
    )
  }
  const valid = items.length > 0 && order.items.every(fits)

  const receive = useMutation({
    mutationFn: () =>
      rpc.admin.stockOrders.receive({ id: order.id, version: order.version, items }),
    onSuccess: async ({ status }) => {
      toast.success(status === "closed" ? m.everything_received() : m.delivery_received())
      await saved()
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) receive.mutate()
  }
  const field = (item: StockOrder["items"][number], part: "received" | "rejected") => (
    <Input
      size="small"
      className="w-28"
      inputMode="numeric"
      aria-label={`${part === "received" ? m.arrived() : m.refused()} ${item.sku}`}
      aria-invalid={fits(item) ? undefined : true}
      disabled={missing(item) === 0}
      value={typed[item.variantId]?.[part] ?? ""}
      onChange={(event) =>
        setTyped({
          ...typed,
          [item.variantId]: { ...typed[item.variantId], [part]: event.target.value },
        })
      }
    />
  )

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      {receive.error ? <Alert variant="error">{toApiError(receive.error).message}</Alert> : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>{m.product()}</TableHeaderCell>
            <TableHeaderCell>{m.sku()}</TableHeaderCell>
            {order.currency ? <TableHeaderCell>{m.unit_cost()}</TableHeaderCell> : null}
            <TableHeaderCell>{m.ordered()}</TableHeaderCell>
            <TableHeaderCell>{m.in_stock()}</TableHeaderCell>
            <TableHeaderCell>{m.refused()}</TableHeaderCell>
            {receiving ? <TableHeaderCell>{m.arrived_now()}</TableHeaderCell> : null}
            {receiving ? <TableHeaderCell>{m.refuse_now()}</TableHeaderCell> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {order.items.map((item) => (
            <TableRow key={item.variantId}>
              <TableCell>{item.productName}</TableCell>
              <TableCell>{item.sku}</TableCell>
              {order.currency ? (
                <TableCell>
                  {item.unitCost === null ? "—" : formatMoney(item.unitCost, order.currency)}
                </TableCell>
              ) : null}
              <TableCell className="tabular-nums">{item.quantity}</TableCell>
              <TableCell className="tabular-nums">{item.received}</TableCell>
              <TableCell className="tabular-nums">{item.rejected}</TableCell>
              {receiving ? <TableCell>{field(item, "received")}</TableCell> : null}
              {receiving ? <TableCell>{field(item, "rejected")}</TableCell> : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {receiving ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              setTyped(
                Object.fromEntries(
                  order.items.map((item) => [item.variantId, { received: String(missing(item)) }]),
                ),
              )
            }
          >
            <Check aria-hidden />
            {m.everything_arrived()}
          </Button>
          <Button type="submit" isLoading={receive.isPending} disabled={!valid}>
            {m.receive()}
          </Button>
        </div>
      ) : null}
    </form>
  )
}
