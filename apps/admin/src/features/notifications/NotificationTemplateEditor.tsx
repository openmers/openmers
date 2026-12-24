import { Alert, Skeleton } from "@openmers/ui"
import { useQueries, useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { NotificationTemplateForm } from "./NotificationTemplateForm"
import type { NotificationType, TemplateDraft } from "./notificationTypes"

/** Loads the template of each of the shop's languages, then hands the editable form the effective content. */
export function NotificationTemplateEditor({
  type,
  onBack,
}: {
  type: NotificationType
  onBack: () => void
}) {
  const list = useQuery(rpc.admin.notifications.list.queryOptions())
  const languages = (list.data?.items ?? []).flatMap((item) =>
    item.type === type ? [item.lang] : [],
  )
  const loaded = useQueries({
    queries: languages.map((lang) =>
      rpc.admin.notifications.templates.get.queryOptions({ input: { type, lang } }),
    ),
  })

  const failed = [list, ...loaded].find(({ error }) => error)
  if (failed) return <Alert variant="error">{toApiError(failed.error).message}</Alert>
  const templates = languages.flatMap((lang, index) => {
    const data = loaded[index]?.data
    return data ? [{ lang, data }] : []
  })
  if (!list.data || templates.length < languages.length) return <Skeleton className="h-48 w-full" />

  const views = Object.fromEntries(
    templates.map(({ lang, data }) => [lang, { subject: data.subject, html: data.html }]),
  ) as Record<string, TemplateDraft>
  const variables = Object.fromEntries(
    templates.map(({ lang, data }) => [lang, data.variables]),
  ) as Record<string, string[]>

  return (
    <NotificationTemplateForm
      type={type}
      onBack={onBack}
      languages={languages}
      views={views}
      variables={variables}
      customized={templates.filter(({ data }) => data.customized).map(({ lang }) => lang)}
    />
  )
}
