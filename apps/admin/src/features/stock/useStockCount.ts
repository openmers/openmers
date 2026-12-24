import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { StockListRow } from "./stockForm"

const COUNT = /^\d{1,9}$/
/** The API takes this many entries in one call. */
const BATCH = 100

type Entry = { sku: string; expected: number; counted: string }

/** Counted quantities typed so far, across searches and pages, and the save that sends them. */
export function useStockCount(locationPublicId: string) {
  const queryClient = useQueryClient()
  const [entries, setEntries] = useState<Record<string, Entry>>({})
  const [problem, setProblem] = useState<string | null>(null)
  const typed = Object.entries(entries)

  const save = useMutation({
    mutationFn: async () => {
      const failed: string[] = []
      for (let start = 0; start < typed.length; start += BATCH) {
        const batch = typed.slice(start, start + BATCH)
        const results = await rpc.admin.stock.levels.count({
          locationPublicId,
          items: batch.map(([variantPublicId, { counted, expected }]) => ({
            variantPublicId,
            counted: Number(counted),
            expected,
          })),
        })
        const done = results.flatMap((row) => (row.ok ? [batch[row.index]?.[0]] : []))
        for (const row of results) {
          if (!row.ok)
            failed.push(
              `${batch[row.index]?.[1].sku}: ${"message" in row ? row.message : row.code}`,
            )
        }
        // saved batches leave the form, so a later failure never sends them again
        setEntries((all) =>
          Object.fromEntries(Object.entries(all).filter(([id]) => !done.includes(id))),
        )
      }
      return { failed, total: typed.length }
    },
    onSuccess: ({ failed, total }) => {
      if (failed.length < total) toast.success(m.counted_variants({ total: total - failed.length }))
      setProblem(failed.length > 0 ? m.not_saved_count_again({ failed: failed.join("; ") }) : null)
      // a refused row is counted against the new quantity, so its old entry goes
      setEntries({})
    },
    onError: (error) => setProblem(toApiError(error).message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: rpc.admin.stock.levels.key() }),
  })

  return {
    problem,
    saving: save.isPending,
    save: () => save.mutate(),
    typedCount: typed.length,
    valid: typed.every(([, entry]) => COUNT.test(entry.counted)),
    value: (variant: string) => entries[variant]?.counted ?? "",
    invalid: (variant: string) => {
      const entry = entries[variant]
      return entry !== undefined && !COUNT.test(entry.counted)
    },
    difference: (row: StockListRow) => {
      const entry = entries[row.variantId]
      return entry && COUNT.test(entry.counted) ? Number(entry.counted) - entry.expected : null
    },
    type: (row: StockListRow, text: string) =>
      setEntries((all) => {
        const { [row.variantId]: before, ...rest } = all
        const counted = text.trim()
        if (counted === "") return rest
        const expected = before?.expected ?? row.onHand
        return { ...rest, [row.variantId]: { sku: row.sku, expected, counted } }
      }),
  }
}
