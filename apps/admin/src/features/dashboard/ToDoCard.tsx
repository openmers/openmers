import { Container, Heading } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"

/** Lists are read one page deep; a longer one reads "50+". */
const PAGE = 50

type Page = { items: unknown[]; nextCursor?: string | null } | undefined

const LINK = "txt-compact-small-plus hover:underline"

/** "3 orders to ship", "50+ orders to ship"; null when there is nothing to do. */
function countLabel(page: Page, one: string, many: string): string | null {
  const count = page?.items.length ?? 0
  if (count === 0) return null
  return `${count}${page?.nextCursor ? "+" : ""} ${count === 1 ? one : many}`
}

/** `/home`: work waiting for the merchant, each line linked to its list; hidden when none waits. */
export function ToDoCard() {
  const orders = useQuery(
    rpc.admin.orders.list.queryOptions({ input: { limit: PAGE, toShip: true } }),
  )
  const returns = useQuery(
    rpc.admin.returns.list.queryOptions({ input: { limit: PAGE, state: "requested" } }),
  )
  const transfers = useQuery(rpc.admin.payments.pendingTransfers.queryOptions())

  const toShip = countLabel(orders.data, "order to ship", "orders to ship")
  const toAnswer = countLabel(returns.data, "return to answer", "returns to answer")
  const toConfirm = countLabel(
    transfers.data,
    "bank transfer to confirm",
    "bank transfers to confirm",
  )
  if (!toShip && !toAnswer && !toConfirm) return null

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">To do</Heading>
      <ul className="flex flex-col gap-2">
        {toShip ? (
          <li>
            <Link to="/orders" search={{ status: "to_ship" }} className={LINK}>
              {toShip}
            </Link>
          </li>
        ) : null}
        {toConfirm ? (
          <li>
            <Link to="/orders" className={LINK}>
              {toConfirm}
            </Link>
          </li>
        ) : null}
        {toAnswer ? (
          <li>
            <Link to="/returns" search={{ status: "requested" }} className={LINK}>
              {toAnswer}
            </Link>
          </li>
        ) : null}
      </ul>
    </Container>
  )
}
