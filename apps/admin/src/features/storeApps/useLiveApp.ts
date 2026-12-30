import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"

/** A live app with what was read before it went live; `missing` when the shop has no such app. */
export function useLiveApp(appKey: string) {
  const apps = useQuery(rpc.admin.storeApps.list.queryOptions())
  const app = apps.data?.items.find(({ key, currentVersion }) => key === appKey && currentVersion)
  const id = app?.liveDraft
  const review = useQuery({
    ...rpc.admin.storeApps.drafts.review.queryOptions({ input: { id: id ?? "" } }),
    enabled: Boolean(id),
  })
  return {
    app,
    missing: Boolean(apps.data && !app),
    review: review.data,
    /** Still on its way; an app from before drafts has none. */
    reviewLoading: Boolean(id && !review.data),
    error: apps.error ?? review.error,
  }
}
