import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { toMinorUnits } from "../prices/money"
import { importStock } from "../stock/importStock"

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

const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`

/** First price and stock of every variant of a new product; blank fields write nothing. */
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
  const { variants } = await rpc.admin.products.get({ publicId })
  if (input.list && amount !== null) {
    const results = await rpc.admin.prices.set({
      priceListPublicId: input.list.publicId,
      items: variants.map((variant) => ({ variantPublicId: variant.publicId, amount })),
    })
    const failed = results.find((result) => !result.ok)
    if (failed && !failed.ok) throw new Error(failed.message ?? failed.code)
  }
  if (input.location && count) {
    const location = input.location.publicId
    const rows = variants.map((variant) => `${csvCell(variant.sku)},${location},${count}`)
    const result = await importStock(["sku,location,on_hand", ...rows].join("\n"))
    if (result.errors[0]) throw new Error(result.errors[0].message)
  }
}
