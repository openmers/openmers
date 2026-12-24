import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { rpc } from "../../lib/api"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { getLocale } from "../../paraglide/runtime.js"

/**
 * What a view of the shop gets there, for a trial in the admin: the shop's own language, and the newest
 * product for a product view.
 * `null` until it is known.
 */
export function useViewProps(view: string | undefined): Record<string, unknown> | null {
  const products = useQuery({
    ...rpc.admin.products.list.queryOptions({ input: { limit: 1 } }),
    enabled: view === "product",
  })
  const [first] = products.data?.items ?? []
  const channel = useActiveChannel()
  const lang = channel?.defaultLang ?? "en"
  const pending = view !== undefined && (channel === null || products.isLoading)
  return useMemo(() => {
    if (pending) return null
    if (view === undefined) return { lang: getLocale() }
    if (view !== "product") return { lang, query: {} }
    return { lang, product: first ? { id: first.publicId, title: first.name } : null }
  }, [view, pending, first, lang])
}
