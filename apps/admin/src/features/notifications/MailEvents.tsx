import { Alert, Copy, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"

/** The address to paste at the mail service, so that dead addresses stop getting mail. */
export function MailEvents({ service }: { service: string | null }) {
  const query = useQuery(rpc.admin.notifications.service.events.queryOptions({ input: {} }))
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4">
      <Text weight="plus">{m.addresses_that_no_longer_exist()}</Text>
      <Text size="small" className="text-muted-foreground">
        {m.add_this_address_as_a_webhook_in_for({ service: service ?? m.your_e_mail_service() })}
      </Text>
      {query.error ? (
        <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
      ) : query.data ? (
        <div className="flex min-w-0 items-center gap-2">
          <Text size="small" className="min-w-0 break-all font-mono">
            {query.data.url}
          </Text>
          <Copy content={query.data.url} aria-label={m.copy_webhook_address()} />
        </div>
      ) : (
        <Skeleton className="h-6" />
      )}
    </div>
  )
}
