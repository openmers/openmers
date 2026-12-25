import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"
import { rpc } from "../../lib/api"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { getLocale } from "../../paraglide/runtime.js"

/**
 * What a view of the shop gets there, for a trial in the admin: the shop's own language, and the newest
 * product for a product view or in the cart.
 * `null` until it is known.
 */
export function useViewProps(view: string | undefined): Record<string, unknown> | null {
  const products = useQuery({
    ...rpc.admin.products.list.queryOptions({ input: { limit: 1 } }),
    enabled: view === "product" || view === "cart",
  })
  const [first] = products.data?.items ?? []
  const inCart = useQuery({
    ...rpc.admin.products.get.queryOptions({ input: { publicId: first?.publicId ?? "" } }),
    enabled: view === "cart" && first !== undefined,
  })
  const variant = inCart.data?.variants[0]?.publicId
  const channel = useActiveChannel()
  const lang = channel?.defaultLang ?? "en"
  const pending = view !== undefined && (channel === null || products.isLoading || inCart.isLoading)
  return useMemo(() => {
    if (pending) return null
    if (view === undefined) return { lang: getLocale() }
    if (view === "cart") {
      const line = { variant, name: first?.name, quantity: 1, personalized: false }
      return { lang, path: "/", cart: { lines: variant ? [line] : [] } }
    }
    if (view === "order") return { lang, path: "/", order: { number: "2026-000001" } }
    if (view === "collection")
      return { lang, path: "/", collection: { slug: "collection", title: "" } }
    if (view === "home" || view === "footer") return { lang, path: "/" }
    if (view !== "product") return { lang, query: {} }
    return { lang, path: "/", product: first ? { id: first.publicId, title: first.name } : null }
  }, [view, pending, first, variant, lang])
}
