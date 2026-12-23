import { useQueryClient } from "@tanstack/react-query"
import { rpc } from "../../lib/api"

/** Shows the order and the stock it moved again after a step. */
export function useStockOrderSaved() {
  const queryClient = useQueryClient()
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: rpc.admin.stockOrders.key() }),
      queryClient.invalidateQueries({ queryKey: rpc.admin.stock.levels.key() }),
    ])
}
