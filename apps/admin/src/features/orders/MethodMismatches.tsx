import { Alert, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

type MethodMismatch = {
  reservation: string
  event: "capture" | "release" | "pending"
  method: string
  reservationMethod: string
  reference: string | null
  amount: number | null
  currency: string | null
  reason: "method" | "amount" | "store_credit"
  expectedAmount: number | null
  expectedCurrency: string | null
  at: number
}

const EVENTS = {
  capture: m.event_capture(),
  release: m.event_release(),
  pending: m.event_pending(),
}

function cause(item: MethodMismatch): string {
  if (item.reason === "store_credit") return m.store_credit_no_longer_covers_the_checkout()
  if (item.reason === "amount" && item.expectedAmount !== null && item.expectedCurrency) {
    return m.wrong_amount_checkout_expected({
      expectedAmount: formatMoney(item.expectedAmount, item.expectedCurrency),
    })
  }
  return m.checkout_used({ reservationMethod: item.reservationMethod })
}

/**
 * Refused payment events whose method differs from the checkout's. They changed nothing, but a
 * refused capture may be real money the admin must refund or reconcile with the provider.
 */
export function MethodMismatchAlert({ items }: { items: readonly MethodMismatch[] }) {
  if (items.length === 0) return null
  return (
    <Alert variant="warning">
      <Text size="small" weight="plus">
        {m.payment_events_that_did_not_match_their_checkout()}
      </Text>
      <Text size="small">{m.nothing_was_settled_or_released_by_them_a()}</Text>
      <ul className="mt-2 flex flex-col gap-1">
        {items.map((item) => (
          <li key={`${item.reservation}:${item.method}:${item.event}:${item.reference ?? ""}`}>
            <Text size="small">
              {m.from_2({
                event: EVENTS[item.event],
                method: item.method,
                item: cause(item),
                detail:
                  item.amount !== null && item.currency
                    ? ` · ${formatMoney(item.amount, item.currency)}`
                    : "",
                detail2: item.reference ? m.ref({ reference: item.reference }) : "",
                reservation: item.reservation,
                at: formatDate(item.at),
              })}
            </Text>
          </li>
        ))}
      </ul>
    </Alert>
  )
}

/** Mismatches whose checkout never became an order; an order shows its own on its page. */
export function MethodMismatchesCard() {
  const query = useQuery(rpc.admin.payments.methodMismatches.queryOptions())
  if (query.error) {
    return (
      <Alert variant="error">
        {m.refused_payment_events_could_not_be_loaded({ message: toApiError(query.error).message })}
      </Alert>
    )
  }
  if (query.isLoading) return <Skeleton className="h-16 w-full" />
  return <MethodMismatchAlert items={query.data?.items ?? []} />
}
