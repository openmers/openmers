import { Alert, Heading, Skeleton, Text } from "@openmers/ui"
import { UserCog, Users } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { MailService } from "./MailService"

/** Settings → Notifications: who sends the shop's mail, and the way to the mails themselves. */
export function NotificationsSettingsPage() {
  const query = useQuery(rpc.admin.notifications.list.queryOptions())
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-96 w-full" />
  return (
    <PageContainer>
      <Heading level="h1">{m.notifications()}</Heading>
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.sender_e_mail()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.sender_e_mail_hint()}
        </Text>
      </div>
      {query.data.emailConfigured ? null : (
        <Alert variant="warning">{m.e_mail_is_not_set_up_or_its()}</Alert>
      )}
      <MailService data={query.data}>
        <LinkRows>
          <LinkRow
            link={{ to: "/settings/notifications/$audience", params: { audience: "customer" } }}
            icon={Users}
            title={m.customer_notifications()}
            hint={m.customer_notifications_hint()}
          />
          <LinkRow
            link={{ to: "/settings/notifications/$audience", params: { audience: "staff" } }}
            icon={UserCog}
            title={m.staff_notifications()}
            hint={m.staff_notifications_hint()}
          />
        </LinkRows>
      </MailService>
    </PageContainer>
  )
}
