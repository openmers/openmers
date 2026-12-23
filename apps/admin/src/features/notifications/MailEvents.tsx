import { Alert, Copy, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { serverErrorMessage } from "../apps/appsForm"

/** The address to paste at the mail service, so that dead addresses stop getting mail. */
export function MailEvents({ service }: { service: string | null }) {
  const query = useQuery(rpc.admin.notifications.service.events.queryOptions({ input: {} }))
  return (
    <div className="flex flex-col gap-2 rounded-lg border bg-card p-4">
      <Text weight="plus">Addresses that no longer exist</Text>
      <Text size="small" className="text-muted-foreground">
        Add this address as a webhook in {service ?? "your e-mail service"}, for its “bounced” and
        “complained” events. The shop then stops writing to dead addresses, which keeps your other
        e-mail out of spam folders. Keep the address to yourself.
      </Text>
      {query.error ? (
        <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
      ) : query.data ? (
        <div className="flex min-w-0 items-center gap-2">
          <Text size="small" className="min-w-0 break-all font-mono">
            {query.data.url}
          </Text>
          <Copy content={query.data.url} aria-label="Copy webhook address" />
        </div>
      ) : (
        <Skeleton className="h-6" />
      )}
    </div>
  )
}
