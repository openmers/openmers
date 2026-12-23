import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { rpc } from "../../lib/api"

/**
 * What a view of the shop gets there, for a trial in the admin: the newest product for a product view.
 * `null` until it is known.
 */
export function useViewProps(view: string | undefined): Record<string, unknown> | null {
  const products = useQuery({
    ...rpc.admin.products.list.queryOptions({ input: { limit: 1 } }),
    enabled: view === "product",
  })
  const [first] = products.data?.items ?? []
  const pending = view === "product" && products.isLoading
  return useMemo(() => {
    if (pending) return null
    if (view === undefined) return {}
    if (view !== "product") return { lang: "en", query: {} }
    return { lang: "en", product: first ? { id: first.publicId, title: first.name } : null }
  }, [view, pending, first])
}
