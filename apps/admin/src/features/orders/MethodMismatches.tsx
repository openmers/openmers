import { Alert, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate, formatMoney } from "../../lib/format"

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

function cause(item: MethodMismatch): string {
  if (item.reason === "store_credit") return "store credit no longer covers the checkout"
  if (item.reason === "amount" && item.expectedAmount !== null && item.expectedCurrency) {
    return `wrong amount, checkout expected ${formatMoney(item.expectedAmount, item.expectedCurrency)}`
  }
  return `checkout used ${item.reservationMethod}`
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
        Payment events that did not match their checkout were refused
      </Text>
      <Text size="small">
        Nothing was settled or released by them. A refused capture may still be money taken by that
        provider: refund or reconcile it there.
      </Text>
      <ul className="mt-2 flex flex-col gap-1">
        {items.map((item) => (
          <li key={`${item.reservation}:${item.method}:${item.event}:${item.reference ?? ""}`}>
            <Text size="small">
              {item.event} from {item.method} ({cause(item)})
              {item.amount !== null && item.currency
                ? ` · ${formatMoney(item.amount, item.currency)}`
                : ""}
              {item.reference ? ` · ref ${item.reference}` : ""} · {item.reservation} ·{" "}
              {formatDate(item.at)}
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
        Refused payment events could not be loaded: {toApiError(query.error).message}
      </Alert>
    )
  }
  if (query.isLoading) return <Skeleton className="h-16 w-full" />
  return <MethodMismatchAlert items={query.data?.items ?? []} />
}
