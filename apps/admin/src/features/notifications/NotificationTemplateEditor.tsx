import { LOCALES } from "@openmers/contract"
import { Alert, Skeleton } from "@openmers/ui"
import { useQueries } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { NotificationTemplateForm } from "./NotificationTemplateForm"
import type { NotificationLang, NotificationType, TemplateDraft } from "./notificationTypes"

/** Loads the template of every language, then hands the editable form the effective content. */
export function NotificationTemplateEditor({
  type,
  onBack,
}: {
  type: NotificationType
  onBack: () => void
}) {
  const loaded = useQueries({
    queries: LOCALES.map((lang) =>
      rpc.admin.notifications.templates.get.queryOptions({ input: { type, lang } }),
    ),
  })

  const failed = loaded.find(({ error }) => error)
  if (failed) return <Alert variant="error">{toApiError(failed.error).message}</Alert>
  const templates = LOCALES.flatMap((lang, index) => {
    const data = loaded[index]?.data
    return data ? [{ lang, data }] : []
  })
  if (templates.length < LOCALES.length) return <Skeleton className="h-48 w-full" />

  const views = Object.fromEntries(
    templates.map(({ lang, data }) => [lang, { subject: data.subject, html: data.html }]),
  ) as Record<NotificationLang, TemplateDraft>
  const variables = Object.fromEntries(
    templates.map(({ lang, data }) => [lang, data.variables]),
  ) as Record<NotificationLang, string[]>

  return (
    <NotificationTemplateForm type={type} onBack={onBack} views={views} variables={variables} />
  )
}
