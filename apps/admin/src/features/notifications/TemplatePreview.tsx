import { Alert, SkeletonPage, Text } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useDebouncedValue } from "../../lib/useDebouncedValue"
import { m } from "../../paraglide/messages.js"
import type { NotificationType, TemplateDraft } from "./notificationTypes"

/** The mail with example data, unsaved edits included, in a frame that runs nothing. */
export function TemplatePreview({
  type,
  lang,
  draft,
}: {
  type: NotificationType
  lang: string
  draft: TemplateDraft | undefined
}) {
  const now: { type: NotificationType; lang: string } & Partial<TemplateDraft> = {
    type,
    lang,
    ...draft,
  }
  const input: typeof now = JSON.parse(useDebouncedValue(JSON.stringify(now), 300))
  const { data, error } = useQuery({
    ...rpc.admin.notifications.preview.queryOptions({ input }),
    placeholderData: keepPreviousData,
  })
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!data) return <SkeletonPage />
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <Text size="small" className="border-b border-border p-4" dir="auto">
        {m.preview_subject({ subject: data.subject })}
      </Text>
      <iframe
        title={m.template_preview()}
        sandbox=""
        srcDoc={data.html}
        className="h-160 w-full bg-background"
      />
    </div>
  )
}
