import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"

/** Lists are read one page deep; a longer one reads "50+". */
const PAGE = 50

type Page = { items: unknown[]; nextCursor?: string | null } | undefined

/** "1", "12", "50+", or null while nothing waits. */
function waiting(page: Page): string | null {
  const count = page?.items.length ?? 0
  return count === 0 ? null : `${count}${page?.nextCursor ? "+" : ""}`
}

/** Order work that waits for the merchant. */
export function useToDo() {
  const enabled = usePermissions().can("orders:read")
  const orders = useQuery({
    ...rpc.admin.orders.list.queryOptions({ input: { limit: PAGE, toShip: true } }),
    enabled,
  })
  const returns = useQuery({
    ...rpc.admin.returns.list.queryOptions({ input: { limit: PAGE, state: "requested" } }),
    enabled,
  })
  const transfers = useQuery({
    ...rpc.admin.payments.pendingTransfers.queryOptions(),
    enabled,
  })
  return {
    toShip: waiting(orders.data),
    returns: waiting(returns.data),
    transfers: waiting(transfers.data),
  }
}
