import { useQuery } from "@tanstack/react-query"
import { meQuery } from "./session"

/** Development only: the storefront's own dev server. A real shop's address comes from the API. */
const DEV_STOREFRONT = import.meta.env.DEV
  ? import.meta.env.VITE_STOREFRONT_URL || "http://localhost:4321"
  : undefined

/** Where visitors see the shop. */
export function useShopUrl(): string {
  const { data: me } = useQuery(meQuery())
  return DEV_STOREFRONT ?? me?.storefrontUrl ?? window.location.origin
}
