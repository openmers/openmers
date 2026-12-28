import { Alert, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { NotFound } from "../shell/NotFound"
import { PageContainer } from "../shell/PageContainer"
import { usePageTitle } from "../shell/usePageTitle"
import {
  NOTIFICATION_GROUPS,
  NOTIFICATION_HINTS,
  NOTIFICATION_LABELS,
  type NotificationType,
} from "./notificationTypes"
import { SmsMessage } from "./SmsMessage"
import { TemplateEditor } from "./TemplateEditor"

/** One mail: how it looks in each of the shop's languages, its text, and the SMS that goes with it. */
export function TemplatePage({ audience, type }: { audience: string; type: string }) {
  const known = Object.entries(NOTIFICATION_GROUPS)
    .find(([name]) => name === audience)?.[1]
    .flatMap(({ types }) => types)
    .find((item) => item === type)
  return known ? <Mail key={known} type={known} /> : <NotFound />
}

function Mail({ type }: { type: NotificationType }) {
  usePageTitle(NOTIFICATION_LABELS[type])
  const query = useQuery(rpc.admin.notifications.list.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  const languages = query.data.items.flatMap((item) => (item.type === type ? [item.lang] : []))
  const sms = query.data.sms.find((item) => item.type === type)
  return (
    <PageContainer wide className="gap-8">
      <div className="flex flex-col gap-1">
        <Heading level="h1">{NOTIFICATION_LABELS[type]}</Heading>
        <Text size="small" className="text-muted-foreground">
          {NOTIFICATION_HINTS[type]}
        </Text>
      </div>
      <TemplateEditor type={type} languages={languages} />
      {sms ? <SmsMessage message={sms} configured={query.data.smsConfigured} /> : null}
    </PageContainer>
  )
}
