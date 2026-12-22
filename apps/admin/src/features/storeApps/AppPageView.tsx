import { Alert, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useCallback, useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { serverErrorMessage } from "../apps/appsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { AppFrame } from "./AppFrame"

/** The page of a live app, or of a draft while it is tried. */
export function AppPageView({ appKey, draft }: { appKey?: string; draft?: string }) {
  const target = useMemo(() => (draft ? { draft } : { key: appKey ?? "" }), [draft, appKey])
  const [errors, setErrors] = useState<string[]>([])
  const addError = useCallback((message: string) => {
    setErrors((all) => (all.includes(message) ? all : [...all, message].slice(-5)))
  }, [])
  // never from the cache: a draft changes under the same name
  const page = useQuery({
    ...rpc.admin.storeApps.page.queryOptions({ input: target }),
    gcTime: 0,
  })
  usePageTitle(draft ? null : (page.data?.name ?? null))
  if (page.error) return <Alert variant="error">{serverErrorMessage(page.error)}</Alert>
  if (!page.data) return <Skeleton className="h-96 w-full" />
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {errors.map((message) => (
        <Alert key={message} variant="error">
          {message}
        </Alert>
      ))}
      <AppFrame page={page.data} target={target} title={page.data.name} onError={addError} />
    </div>
  )
}
