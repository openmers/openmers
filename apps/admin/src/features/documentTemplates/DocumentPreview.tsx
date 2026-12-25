import { Alert, Skeleton } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { PickListField } from "./templateNames"

/** The document printed from a sample order, unsaved changes included, in a frame that runs nothing. */
export function DocumentPreview({
  content,
}: {
  content: { html: string } | { fields: PickListField[] }
}) {
  const { data, error } = useQuery({
    ...rpc.admin.documents.templates.preview.queryOptions({ input: content }),
    placeholderData: keepPreviousData,
  })
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!data) return <Skeleton className="h-160 w-full" />
  return (
    <iframe
      title={m.template_preview()}
      sandbox=""
      srcDoc={data.html}
      className="h-160 w-full rounded-lg border border-border bg-white p-4"
    />
  )
}
