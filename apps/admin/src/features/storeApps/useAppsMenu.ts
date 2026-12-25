import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"

export type MenuApp = Awaited<ReturnType<typeof rpc.admin.storeApps.menu>>["items"][number]

/** Live apps with a page that this admin may open. */
export function useAppsMenu(): MenuApp[] {
  const { data } = useQuery({ ...rpc.admin.storeApps.menu.queryOptions(), staleTime: 60_000 })
  return data?.items ?? []
}
