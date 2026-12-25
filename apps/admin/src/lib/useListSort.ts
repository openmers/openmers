import type { DataTableSortingState } from "@openmers/ui"
import { useState } from "react"

/** Sorting of a list the server sorts: `input` goes into the request, `sorting` into the table. */
export function useListSort<Sort extends string>(
  /** Table column to the name the API sorts by. */
  columns: Record<string, Sort>,
  onChange: () => void,
) {
  const [state, setState] = useState<DataTableSortingState | null>(null)
  const sort = state ? columns[state.id] : undefined
  return {
    input: sort ? { sort, ascending: state?.desc ? undefined : true } : {},
    sorting: {
      state,
      onSortingChange: (next: DataTableSortingState | null) => {
        setState(next)
        onChange()
      },
    },
  }
}
