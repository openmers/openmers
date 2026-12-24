import { toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { serverLabel } from "../../lib/serverText"
import { useUnsavedGuard } from "../../lib/useUnsavedGuard"
import { m } from "../../paraglide/messages.js"
import { type ListedPrice, type PriceEntry, readEntries, toEntry } from "./priceEntry"
import type { PriceList } from "./priceForm"

const CLEAR_MAX = 100
const SET_MAX = 500

function parts<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, at) =>
    items.slice(at * size, (at + 1) * size),
  )
}

/** Prices typed into the table: they stay while pages and filters change, until they are saved. */
export function usePriceEdits(list: PriceList) {
  const queryClient = useQueryClient()
  const priceListPublicId = list.publicId
  const [edited, setEdited] = useState<Record<string, PriceEntry>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const dirty = Object.keys(edited).length > 0
  useUnsavedGuard(dirty, m.your_changes_have_not_been_saved())

  const save = useMutation({
    mutationFn: async ({ items, cleared }: ReturnType<typeof readEntries>) => {
      const failed: Record<string, string> = {}
      for (const part of parts(items, SET_MAX)) {
        for (const result of await rpc.admin.prices.set({ priceListPublicId, items: part })) {
          const id = part[result.index]?.variantPublicId
          if (id && !result.ok) failed[id] = serverLabel(result.message ?? result.code)
        }
      }
      for (const variantPublicIds of parts(cleared, CLEAR_MAX)) {
        await rpc.admin.prices.clear({ priceListPublicId, variantPublicIds })
      }
      return failed
    },
    onSuccess: async (failed) => {
      // The new prices first, so that a saved row does not show its old one in between.
      await queryClient.invalidateQueries({ queryKey: rpc.admin.prices.key() })
      setErrors(failed)
      setEdited((current) =>
        Object.fromEntries(Object.entries(current).filter(([id]) => id in failed)),
      )
      if (Object.keys(failed).length > 0) toast.error(m.some_prices_were_not_saved())
      else toast.success(m.prices_saved())
    },
    onError: (failure) => toast.error(toApiError(failure).message),
  })

  return {
    dirty,
    errors,
    isPending: save.isPending,
    entry: (row: ListedPrice) => edited[row.variantPublicId] ?? toEntry(row, list.currency),
    change(row: ListedPrice, change: Partial<PriceEntry>) {
      const { [row.variantPublicId]: before, ...others } = edited
      const saved = toEntry(row, list.currency)
      const next = { ...(before ?? saved), ...change }
      const same = next.amount === saved.amount && next.compareAt === saved.compareAt
      setEdited(same ? others : { ...others, [row.variantPublicId]: next })
    },
    discard() {
      setEdited({})
      setErrors({})
    },
    save() {
      const read = readEntries(edited, list.currency)
      setErrors(Object.fromEntries(read.invalid.map((id) => [id, m.enter_a_valid_price()])))
      if (read.invalid.length === 0) save.mutate(read)
    },
  }
}
