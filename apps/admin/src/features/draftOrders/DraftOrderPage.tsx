import { Alert, Badge, Container, Heading, SkeletonCard, Text, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatMoney } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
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
      toast.success(m.draft_saved())
      await queryClient.invalidateQueries({ queryKey: rpc.admin.draftOrders.key() })
    },
  })
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  const draft = query.data
  if (!draft) return <SkeletonCard className="h-40" />
  const editable = can("orders:write") && (draft.status === "open" || draft.status === "sent")

  return (
    <div className="flex flex-col gap-3">
      <Container className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Link to="/orders/drafts" className="text-sm font-medium hover:underline">
            {m.draft_orders()}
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
                {m.order_2({ number: draft.order.number })}
              </Link>
            ) : null}
          </div>
        </div>
        {draft.exchangeOf ? (
          <Text size="small" className="text-muted-foreground">
            {m.replaces_goods_returned_from()}{" "}
            <Link
              to="/orders/$orderId"
              params={{ orderId: draft.exchangeOf.id }}
              className="hover:underline"
            >
              {m.order_3({ number: draft.exchangeOf.number })}
            </Link>
            {m.leave_the_prices_at_0_or_enter_the()}
          </Text>
        ) : null}
        <Totals draft={draft} />
        {editable ? <DraftOrderActions draft={draft} /> : null}
        {draft.status === "paying" ? (
          <Text size="small" className="text-muted-foreground">
            {m.a_payment_is_under_way_so_the_draft()}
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
    [m.items(), totals.subtotal],
    [m.discount(), totals.discount ? -totals.discount : 0],
    [m.delivery(), totals.shipping],
    [m.tax(), totals.tax],
    [m.total(), totals.gross],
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
