import { Alert, Badge, Container, Heading, Skeleton, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { usePageTitle } from "../shell/usePageTitle"
import { DraftOrderActions } from "./DraftOrderActions"
import { DraftOrderForm } from "./DraftOrderForm"
import { type DraftOrder, type DraftOrderInput, statusLabels, valuesOf } from "./draftOrderForm"

/** One draft: its totals, what to do next and everything it holds. */
export function DraftOrderPage({ id }: { id: string }) {
  const { can } = usePermissions()
  const queryClient = useQueryClient()
  const query = useQuery(rpc.admin.draftOrders.get.queryOptions({ input: { id } }))
  usePageTitle(query.data?.number)
  const save = useMutation({
    mutationFn: (input: DraftOrderInput & { version: number }) =>
      rpc.admin.draftOrders.update({ id, ...input }),
    onSuccess: async () => {
      toast.success("Draft saved")
      await queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })
    },
  })
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  const draft = query.data
  if (!draft) return <Skeleton className="h-40 w-full" />
  const editable = can("orders:write") && (draft.status === "open" || draft.status === "sent")

  return (
    <div className="flex flex-col gap-3">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Link to="/orders/drafts" className="text-sm font-medium hover:underline">
            ← Draft orders
          </Link>
          <div className="flex items-center gap-2">
            <Heading level="h2">{draft.number}</Heading>
            <Badge>{statusLabels[draft.status]}</Badge>
            {draft.order ? (
              <Link
                to="/orders/$orderId"
                params={{ orderId: draft.order.id }}
                className="text-sm font-medium hover:underline"
              >
                Order {draft.order.number}
              </Link>
            ) : null}
          </div>
        </div>
        {draft.exchangeOf ? (
          <Text size="small" className="text-muted-foreground">
            Replaces goods returned from{" "}
            <Link
              to="/orders/$orderId"
              params={{ orderId: draft.exchangeOf.id }}
              className="hover:underline"
            >
              order {draft.exchangeOf.number}
            </Link>
            . Leave the prices at 0, or enter the difference the customer pays. That return is not
            refunded; deleting this draft before the goods arrive brings the refund back.
          </Text>
        ) : null}
        <Totals draft={draft} />
        {editable ? <DraftOrderActions draft={draft} /> : null}
        {draft.status === "paying" ? (
          <Text size="small" className="text-muted-foreground">
            A payment is under way, so the draft cannot be changed now.
          </Text>
        ) : null}
      </Container>
      <Container>
        {editable ? (
          <DraftOrderForm
            key={draft.version}
            initial={valuesOf(draft)}
            address={draft.shippingAddress}
            error={save.error ? toApiError(save.error).message : null}
            saving={save.isPending}
            onSave={(input) => save.mutate({ ...input, version: draft.version })}
          />
        ) : (
          <ul className="flex flex-col gap-1">
            {draft.lines.map((line, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed list, free items can repeat
              <li key={index}>
                <Text size="small">
                  {line.quantity} × {line.name}
                  {line.amount === null ? "" : ` · ${formatMoney(line.amount, draft.currency)}`}
                </Text>
              </li>
            ))}
          </ul>
        )}
      </Container>
    </div>
  )
}

function Totals({ draft }: { draft: DraftOrder }) {
  const { totals, currency } = draft
  const rows = [
    ["Items", totals.subtotal],
    ["Discount", -totals.discount],
    ["Delivery", totals.shipping],
    ["Tax", totals.tax],
    ["Total", totals.gross],
  ] as const
  return (
    <dl className="flex flex-wrap gap-6">
      {rows.map(([label, amount]) => (
        <div key={label} className="flex flex-col">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="tabular-nums">{formatMoney(amount, currency)}</dd>
        </div>
      ))}
    </dl>
  )
}
