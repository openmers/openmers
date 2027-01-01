import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { toMajorUnits, toMinorUnits } from "../prices/money"
import { applyRule } from "../prices/priceRule"
import { importStock } from "../stock/importStock"
import { parseCount, usePriceStockColumns } from "./priceStock"
import type { ProductDetail } from "./productFormState"
import {
  beforeColumn,
  carried,
  cell,
  stockLine,
  type Typed,
  typedProblem,
  without,
} from "./typedCells"
import { type Carry, isNew, NEW_VARIANT } from "./variants/useVariantDrafts"

type PriceList = ReturnType<typeof usePriceStockColumns>["lists"][number]

const done = (work: Promise<unknown>) =>
  work.then(
    () => true,
    () => false,
  )

/** Where what was typed for an unsaved variant goes once it is stored. */
export type Target = {
  from: string
  variantPublicId: string
  /** Its stock is written by this code, many at a time; null when it is not counted. */
  sku?: string | null
}

/** Most variants one price request or write takes. */
const CHUNK = 100
const chunks = <T>(items: readonly T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / CHUNK) }, (_, at) =>
    items.slice(at * CHUNK, (at + 1) * CHUNK),
  )

/**
 * Base prices of all variants and the stock of the `shown` ones, typed in place and saved together.
 * Stock is read one variant at a time, so only for those on the screen or typed into.
 */
export function useVariantCells(
  variants: ProductDetail["variants"],
  shown: ProductDetail["variants"] = variants,
) {
  const queryClient = useQueryClient()
  const columns = usePriceStockColumns()
  const { lists, locations } = columns
  // Only typed cells live here, keyed by variant and column, so a refetch never discards them.
  const [typed, setTyped] = useState<Typed>({})
  const [problem, setProblem] = useState<string | null>(null)
  const ids = variants.map((variant) => variant.publicId)
  const listIds = lists.map((list) => list.publicId)
  const prices = useQueries({
    queries: chunks(ids.filter((id) => !isNew(id))).map((variantPublicIds) => ({
      ...rpc.admin.prices.get.queryOptions({
        input: { variantPublicIds, priceListPublicIds: listIds },
      }),
      enabled: listIds.length > 0,
    })),
    combine: (results) => ({
      rows: results.flatMap((result) => result.data ?? []),
      isLoading: results.some((result) => result.isLoading),
    }),
  })
  const counted = variants.filter(
    (variant) =>
      variant.trackInventory &&
      !isNew(variant.publicId) &&
      (shown.includes(variant) ||
        locations.some(({ publicId }) => cell(variant.publicId, publicId) in typed)),
  )
  const levels = useQueries({
    queries: counted.map((variant) => ({
      ...rpc.admin.stock.levels.get.queryOptions({ input: { variantPublicId: variant.publicId } }),
      enabled: locations.length > 0,
    })),
  })

  const stored = (variant: string, list: PriceList) =>
    prices.rows.find(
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
  const level = (variant: string, location: string) =>
    levels[counted.findIndex(({ publicId }) => publicId === variant)]?.data?.find(
      (item) => item.location === location,
    )
  const onHand = (variant: string, location: string) => level(variant, location)?.onHand ?? 0

  const save = useMutation({
    /** `created`: only what was typed for the new variants, now under their own ids. */
    mutationFn: async (created?: Target[]) => {
      const targets: Target[] = created ?? ids.map((id) => ({ from: id, variantPublicId: id }))
      for (const list of lists) {
        const cleared: string[] = []
        const items = targets.flatMap(({ from, variantPublicId }) => {
          const price = typed[cell(from, list.publicId)]
          const before = typed[cell(from, beforeColumn(list.publicId))]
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
        for (const variantPublicIds of chunks(cleared)) {
          await rpc.admin.prices.clear({ priceListPublicId: list.publicId, variantPublicIds })
        }
        for (const part of chunks(items)) {
          const results = await rpc.admin.prices.set({
            priceListPublicId: list.publicId,
            items: part,
          })
          const failed = results.find((result) => !result.ok)
          if (failed && !failed.ok) throw new Error(failed.message ?? failed.code)
        }
      }
      const rows: string[] = []
      for (const { from, variantPublicId, sku } of targets) {
        if (sku === null) continue
        for (const { publicId: locationPublicId } of locations) {
          const value = typed[cell(from, locationPublicId)]
          if (value === undefined) continue
          const count = parseCount(value)
          if (count === null) throw new Error(m.stock_must_be_a_whole_number_zero_or())
          // sent as a difference, so a sale made meanwhile is not overwritten
          if (sku) {
            if (count > 0) rows.push(stockLine(sku, locationPublicId, count))
            continue
          }
          const delta = count - onHand(variantPublicId, locationPublicId)
          if (delta === 0) continue
          await rpc.admin.stock.levels.adjust({ variantPublicId, locationPublicId, delta })
        }
      }
      if (rows.length > 0) {
        const { errors } = await importStock(["sku,location,on_hand", ...rows].join("\n"))
        if (errors[0]) throw new Error(errors[0].message)
      }
    },
    onSuccess: () => setProblem(null),
    onError: (failure) =>
      setProblem(
        failure instanceof Error && failure.constructor === Error
          ? failure.message
          : toApiError(failure).message,
      ),
    onSettled: async (_data, failure, created) => {
      // Also after a failure: what was written before it must not be sent a second time.
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() }),
        queryClient.invalidateQueries({ queryKey: rpc.admin.stock.key() }),
      ])
      // what was typed for a new variant waits until that one is there
      if (!failure)
        setTyped((now) => without(now, created ? created.map((item) => item.variantPublicId) : ids))
    },
  })

  return {
    ...columns,
    problem,
    /** Nothing was typed. */
    untouched: Object.keys(typed).length === 0,
    /** Writes what was typed; false when it could not, with the reason in `problem`. */
    save: () =>
      Object.keys(typed).length === 0 ? Promise.resolve(true) : done(save.mutateAsync(undefined)),
    /** Writes the price and stock typed for the new variant; refused ones stay typed under its own id. */
    saveNew: (created: string) => {
      setTyped((now) =>
        Object.fromEntries(
          Object.entries(now).map(([key, value]) => [
            key.startsWith(`${NEW_VARIANT}:`) ? created + key.slice(NEW_VARIANT.length) : key,
            value,
          ]),
        ),
      )
      return done(save.mutateAsync([{ from: NEW_VARIANT, variantPublicId: created }]))
    },
    /** Writes what was typed for the variants of a product that was just stored. */
    saveAll: (targets: Target[]) => done(save.mutateAsync(targets)),
    /** Whether what was typed for these can be written, with the reason in `problem` when not. */
    check: (variantIds: string[]): boolean => {
      const found = typedProblem(typed, variantIds, columns)
      setProblem(found)
      return found === null
    },
    carry: (moves: Carry[]) => setTyped((now) => carried(now, moves, locations)),
    drop: (variant: string) => setTyped((now) => without(now, [variant])),
    loaded: !levels.some((level) => level.isLoading) && !prices.isLoading,
    price: (variant: string, list: PriceList) =>
      typed[cell(variant, list.publicId)] ??
      ((byRate(variant, list) && ratePrice(variant, list)) || priceOf(variant, list)),
    byRate,
    ratePrice,
    before: (variant: string, list: PriceList) =>
      typed[cell(variant, beforeColumn(list.publicId))] ?? beforeOf(variant, list),
    stock: (variant: string, location: string) =>
      typed[cell(variant, location)] ?? String(onHand(variant, location)),
    /** Whether the stock of this variant is read. */
    counts: (variant: string) =>
      isNew(variant) || counted.some(({ publicId }) => publicId === variant),
    reserved: (variant: string, location: string) => level(variant, location)?.reserved ?? 0,
    /** Types the same value into one column of these variants. */
    type: (variantIds: string[], column: string, value: string) =>
      setTyped((now) => ({
        ...now,
        ...Object.fromEntries(variantIds.map((id) => [cell(id, column), value])),
      })),
  }
}
