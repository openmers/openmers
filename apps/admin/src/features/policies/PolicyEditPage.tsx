import { Alert, Skeleton } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { PolicyForm } from "./PolicyForm"
import { POLICIES } from "./policyRoles"

/** One written policy: its text per language, saved and published together. */
export function PolicyEditPage({ role }: { role: string }) {
  const kind = POLICIES.find((item) => item.role === role)
  usePageTitle(kind?.label ?? "")
  const policies = useQuery(rpc.admin.pages.policies.list.queryOptions())
  const templates = useQuery(rpc.admin.pages.legalTemplates.queryOptions())
  const pageId = policies.data?.items.find((item) => item.role === role)?.page?.publicId
  const page = useQuery({
    ...rpc.admin.pages.get.queryOptions({ input: { publicId: pageId ?? "" } }),
    enabled: pageId !== undefined,
  })

  if (!kind) return <NotFound />
  const error = policies.error ?? templates.error ?? page.error
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!policies.data || !templates.data || (pageId && !page.data))
    return <Skeleton className="h-96 w-full" />
  return (
    <PolicyForm
      kind={kind}
      page={(pageId && page.data) || null}
      templates={templates.data.filter((item) => item.role === role)}
    />
  )
}
