import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"

/** Base price lists (one per currency) and the channel's warehouses: the columns of the price card. */
export function usePriceStockColumns() {
  const { can } = usePermissions()
  const lists = useQuery({
    ...rpc.admin.priceLists.list.queryOptions({ input: {} }),
    enabled: can("prices:read"),
  })
  const locations = useQuery({
    ...rpc.admin.stock.locations.list.queryOptions({ input: {} }),
    enabled: can("stock:read"),
  })
  return {
    canPrice: can("prices:write"),
    canStock: can("stock:write"),
    lists: (lists.data ?? []).filter((list) => list.type === "base"),
    locations: (locations.data ?? [])
      .filter((location) => location.active && location.channelPriority !== null)
      .sort((a, b) => (a.channelPriority ?? 0) - (b.channelPriority ?? 0)),
    isLoading: lists.isLoading || locations.isLoading,
    error: lists.error ?? locations.error,
  }
}

/** A stock count as typed: a whole number from zero up, otherwise null. */
export function parseCount(value: string): number | null {
  const text = value.trim()
  const count = Number(text)
  return /^\d+$/.test(text) && Number.isSafeInteger(count) ? count : null
}
