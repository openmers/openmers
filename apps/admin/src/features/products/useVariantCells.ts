import { toast } from "@openmers/ui"
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { toMajorUnits, toMinorUnits } from "../prices/money"
import { applyRule } from "../prices/priceRule"
import { parseCount, usePriceStockColumns } from "./priceStock"
import type { ProductDetail } from "./productFormState"

type PriceList = ReturnType<typeof usePriceStockColumns>["lists"][number]

/** Column of the price before a discount in this list. */
export const beforeColumn = (list: string) => `${list}#before`

/** Base prices and on-hand stock of the shown variants, typed in place and saved together. */
export function useVariantCells(shown: ProductDetail["variants"]) {
  const queryClient = useQueryClient()
  const columns = usePriceStockColumns()
  const { lists, locations } = columns
  // Only typed cells live here, keyed by variant and column, so a refetch never discards them.
  const [typed, setTyped] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const ids = shown.map((variant) => variant.publicId)
  const listIds = lists.map((list) => list.publicId)
  const prices = useQuery({
    ...rpc.admin.prices.get.queryOptions({
      input: { variantPublicIds: ids, priceListPublicIds: listIds },
    }),
    enabled: listIds.length > 0 && ids.length > 0,
  })
  const levels = useQueries({
    queries: shown.map((variant) => ({
      ...rpc.admin.stock.levels.get.queryOptions({ input: { variantPublicId: variant.publicId } }),
      enabled: locations.length > 0 && variant.trackInventory,
    })),
  })

  const cell = (variant: string, column: string) => `${variant}:${column}`
  const stored = (variant: string, list: PriceList) =>
    prices.data?.find(
      (item) => item.variant === variant && item.priceList === list.publicId && item.minQty === 1,
    )
  const major = (amount: number | null | undefined, list: PriceList) =>
    amount == null ? "" : toMajorUnits(amount, list.currency)
  const priceOf = (variant: string, list: PriceList) => major(stored(variant, list)?.amount, list)
  const beforeOf = (variant: string, list: PriceList) =>
    major(stored(variant, list)?.compareAtAmount, list)
  const shownPrice = (variant: string, list: PriceList) =>
    typed[cell(variant, list.publicId)] ?? priceOf(variant, list)
  /** The price is the list's rule applied to another list, not typed in. */
  const byRate = (variant: string, list: PriceList) => {
    const value = typed[cell(variant, list.publicId)]
    if (!list.follow) return false
    return value === undefined ? stored(variant, list)?.derived !== false : value.trim() === ""
  }
  /** What the rule gives for the price that is on the screen now; "" when it cannot tell. */
  const ratePrice = (variant: string, list: PriceList) => {
    const source = lists.find((other) => other.publicId === list.follow?.sourcePublicId)
    const from = source ? toMinorUnits(shownPrice(variant, source), source.currency) : null
    if (!list.follow || !source || !from) return ""
    return major(applyRule(list.follow, from, source.currency, list.currency), list)
  }
  const onHand = (index: number, location: string) =>
    levels[index]?.data?.find((level) => level.location === location)?.onHand ?? 0

  const save = useMutation({
    mutationFn: async () => {
      for (const list of lists) {
        const cleared: string[] = []
        const items = ids.flatMap((variantPublicId) => {
          const price = typed[cell(variantPublicId, list.publicId)]
          const before = typed[cell(variantPublicId, beforeColumn(list.publicId))]
          if (price === undefined && before === undefined) return []
          // Emptied: the price goes, or comes from the rule again. The shop's own price has to stay.
          if (
            price?.trim() === "" &&
            !before?.trim() &&
            !(list.isDefault && stored(variantPublicId, list))
          ) {
            if (stored(variantPublicId, list)) cleared.push(variantPublicId)
            return []
          }
          const amount = toMinorUnits(price ?? priceOf(variantPublicId, list), list.currency)
          const was = before ?? beforeOf(variantPublicId, list)
          const compareAtAmount = was.trim() === "" ? null : toMinorUnits(was, list.currency)
          if (amount === null || (compareAtAmount === null && was.trim() !== "")) {
            throw new Error(m.enter_a_valid_price_in_every_changed_row())
          }
          return [{ variantPublicId, amount, compareAtAmount }]
        })
        if (cleared.length > 0) {
          await rpc.admin.prices.clear({
            priceListPublicId: list.publicId,
            variantPublicIds: cleared,
          })
        }
        if (items.length === 0) continue
        const results = await rpc.admin.prices.set({ priceListPublicId: list.publicId, items })
        const failed = results.find((result) => !result.ok)
        if (failed && !failed.ok) throw new Error(failed.message ?? failed.code)
      }
      for (const [index, variantPublicId] of ids.entries()) {
        for (const { publicId: locationPublicId } of locations) {
          const value = typed[cell(variantPublicId, locationPublicId)]
          if (value === undefined) continue
          const count = parseCount(value)
          if (count === null) throw new Error(m.stock_must_be_a_whole_number_zero_or())
          // sent as a difference, so a sale made meanwhile is not overwritten
          const delta = count - onHand(index, locationPublicId)
          if (delta === 0) continue
          await rpc.admin.stock.levels.adjust({ variantPublicId, locationPublicId, delta })
        }
      }
    },
    onSuccess: () => {
      setProblem(null)
      toast.success(m.prices_and_stock_saved())
    },
    onError: (failure) =>
      setProblem(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
    onSettled: async (_data, failure) => {
      // Also after a failure: what was written before it must not be sent a second time.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.stock.key() }),
      ])
      if (!failure) setTyped({})
    },
  })

  return {
    ...columns,
    problem,
    save,
    loaded: !levels.some((level) => level.isLoading) && !prices.isLoading,
    dirty: Object.keys(typed).length > 0,
    price: (variant: string, list: PriceList) =>
      typed[cell(variant, list.publicId)] ??
      ((byRate(variant, list) && ratePrice(variant, list)) || priceOf(variant, list)),
    byRate,
    ratePrice,
    before: (variant: string, list: PriceList) =>
      typed[cell(variant, beforeColumn(list.publicId))] ?? beforeOf(variant, list),
    stock: (variant: string, location: string) =>
      typed[cell(variant, location)] ?? String(onHand(ids.indexOf(variant), location)),
    /** Types the same value into one column of these variants. */
    type: (variantIds: string[], column: string, value: string) =>
      setTyped((now) => ({
        ...now,
        ...Object.fromEntries(variantIds.map((id) => [cell(id, column), value])),
      })),
  }
}
