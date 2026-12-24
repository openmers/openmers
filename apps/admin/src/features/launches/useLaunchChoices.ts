import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import type { Choice } from "./RecordChoices"

const runsNow = (record: { startsAt: number | null; endsAt: number | null }) => {
  const now = Date.now()
  return (record.startsAt ?? 0) <= now && (record.endsAt ?? Number.POSITIVE_INFINITY) > now
}

/** What a launch can hold: the shop's promotions, and its price lists other than the base ones. */
export function useLaunchChoices() {
  const { can } = usePermissions()
  const promotions = useQuery(rpc.admin.promotions.list.queryOptions({ input: { limit: 100 } }))
  const priceLists = useQuery({
    ...rpc.admin.priceLists.list.queryOptions({ input: {} }),
    enabled: can("prices:write"),
  })
  return {
    error: promotions.error ?? priceLists.error,
    isLoading: promotions.isLoading || priceLists.isLoading,
    promotions: (promotions.data?.items ?? []).map(
      (record): Choice => ({
        id: record.publicId,
        name: record.name,
        live: record.enabled && runsNow(record),
      }),
    ),
    priceLists: (priceLists.data ?? [])
      .filter((list) => list.type !== "base")
      .map(
        (list): Choice => ({
          id: list.publicId,
          name: `${list.name} (${list.currency})`,
          live: list.status === "active" && runsNow(list),
        }),
      ),
  }
}
