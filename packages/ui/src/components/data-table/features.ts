import {
  columnFilteringFeature,
  columnOrderingFeature,
  columnVisibilityFeature,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
} from "@tanstack/table-core"
import { storeReactivityBindings } from "@tanstack/table-core/store-reactivity-bindings"

/**
 * The table-core features DataTable uses. Sorting stays manual by default
 * for server-paged lists; client-side sorting opts into the sorted row model.
 */
export const dataTableFeatures = tableFeatures({
  coreReactivityFeature: storeReactivityBindings(),
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
  columnFilteringFeature,
  columnVisibilityFeature,
  columnOrderingFeature,
})

export type DataTableFeatureSet = typeof dataTableFeatures
