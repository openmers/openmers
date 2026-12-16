import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { mapSearchResults } from "./globalSearchResults"

const RESULT_LIMIT = 5

function useDebouncedValue(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Global search state: permissions, debounced lists per resource and the merged result rows. */
export function useGlobalSearch(open: boolean) {
  const { can } = usePermissions()
  const [query, setQuery] = useState("")
  const trimmed = query.trim()
  const debounced = useDebouncedValue(trimmed, 250)
  const canProducts = can("products:read")
  const canOrders = can("orders:read")
  const canCustomers = can("customers:read")
  const canCollections = can("products:read")
  const canPages = can("pages:read")
  const enabled = open && debounced.length > 0
  const input = { q: debounced, limit: RESULT_LIMIT }
  const queryOptions = { enabled, placeholderData: keepPreviousData }

  const products = useQuery({
    ...rpc.admin.products.list.queryOptions({ input }),
    ...queryOptions,
    enabled: enabled && canProducts,
  })
  const orders = useQuery({
    ...rpc.admin.orders.list.queryOptions({ input }),
    ...queryOptions,
    enabled: enabled && canOrders,
  })
  const customers = useQuery({
    ...rpc.admin.customers.list.queryOptions({ input }),
    ...queryOptions,
    enabled: enabled && canCustomers,
  })
  const collections = useQuery({
    ...rpc.admin.collections.list.queryOptions({ input }),
    ...queryOptions,
    enabled: enabled && canCollections,
  })
  const pages = useQuery({
    ...rpc.admin.pages.list.queryOptions({ input }),
    ...queryOptions,
    enabled: enabled && canPages,
  })

  const results = useMemo(
    () =>
      mapSearchResults({
        products: canProducts ? products.data?.items : undefined,
        orders: canOrders ? orders.data?.items : undefined,
        customers: canCustomers ? customers.data?.items : undefined,
        collections: canCollections ? collections.data?.items : undefined,
        pages: canPages ? pages.data?.items : undefined,
      }),
    [
      canProducts,
      canOrders,
      canCustomers,
      canCollections,
      canPages,
      products.data,
      orders.data,
      customers.data,
      collections.data,
      pages.data,
    ],
  )

  const error =
    products.error ?? orders.error ?? customers.error ?? collections.error ?? pages.error
  const errorMessage = error ? toApiError(error).message : null
  const waiting = trimmed.length > 0 && debounced !== trimmed
  const loading =
    enabled &&
    (waiting ||
      products.isLoading ||
      orders.isLoading ||
      customers.isLoading ||
      collections.isLoading ||
      pages.isLoading)

  return { query, setQuery, trimmed, results, errorMessage, loading }
}
