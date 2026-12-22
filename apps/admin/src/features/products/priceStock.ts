import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { toMinorUnits } from "../prices/money"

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
    error: lists.error ?? locations.error,
  }
}

/** A stock count as typed: a whole number from zero up, otherwise null. */
export function parseCount(value: string): number | null {
  const text = value.trim()
  const count = Number(text)
  return /^\d+$/.test(text) && Number.isSafeInteger(count) ? count : null
}

/** First price and stock of a product that was just created; blank fields write nothing. */
export async function saveFirstPriceAndStock(
  publicId: string,
  input: {
    price: string
    quantity: string
    list?: { publicId: string; currency: string }
    location?: { publicId: string }
  },
): Promise<void> {
  const amount = input.list ? toMinorUnits(input.price, input.list.currency) : null
  const count = parseCount(input.quantity)
  if (amount === null && !count) return
  const variant = (await rpc.admin.products.get({ publicId })).variants[0]
  if (!variant) return
  const variantPublicId = variant.publicId
  if (input.list && amount !== null) {
    const [result] = await rpc.admin.prices.set({
      priceListPublicId: input.list.publicId,
      items: [{ variantPublicId, amount }],
    })
    if (result && !result.ok) throw new Error(result.message ?? result.code)
  }
  if (input.location && count) {
    await rpc.admin.stock.levels.adjust({
      variantPublicId,
      locationPublicId: input.location.publicId,
      delta: count,
    })
  }
}
