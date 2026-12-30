import { Alert, Skeleton, toast } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useCallback, useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { AppFrame, type AppTarget } from "./AppFrame"
import { useViewProps } from "./useViewProps"

/** The page of a live app, or of a draft while it is tried; `view` names one that visitors see. */
export function AppPageView({
  appKey,
  draft,
  view,
}: {
  appKey?: string
  draft?: string
  view?: string
}) {
  const props = useViewProps(view)
  const target: AppTarget = useMemo(
    () => (draft ? { draft } : { key: appKey ?? "" }),
    [draft, appKey],
  )
  const [errors, setErrors] = useState<string[]>([])
  const addError = useCallback((message: string) => {
    setErrors((all) => (all.includes(message) ? all : [...all, message].slice(-5)))
  }, [])
  const navigate = useNavigate()
  /** The one place of the admin an app may lead to: where its own keys are typed in. */
  const open = useCallback(
    (path: string) => {
      if (path !== "/keys" || view) return
      if (appKey) void navigate({ to: "/settings/apps/$appKey/keys", params: { appKey } })
      else toast.info(m.app_keys_after_apply())
    },
    [navigate, appKey, view],
  )
  // never from the cache: a draft changes under the same name
  const page = useQuery({
    ...rpc.admin.storeApps.page.queryOptions({ input: { target, view } }),
    gcTime: 0,
  })
  usePageTitle(draft ? null : (page.data?.name ?? null))
  if (page.error) return <Alert variant="error">{serverErrorMessage(page.error)}</Alert>
  if (!page.data || !props) return <Skeleton className="h-96 w-full" />
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {errors.map((message) => (
        <Alert key={message} variant="error">
          {message}
        </Alert>
      ))}
      <AppFrame
        page={page.data}
        target={target}
        title={page.data.name}
        props={props}
        inShop={view !== undefined}
        onError={addError}
        onOpen={open}
      />
    </div>
  )
}
