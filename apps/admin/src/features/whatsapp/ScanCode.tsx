import { Alert, Container, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** The code that links the phone; WhatsApp renews it every few seconds. */
export function ScanCode() {
  const query = useQuery({ ...rpc.admin.whatsapp.code.queryOptions(), refetchInterval: 5_000 })
  const image = query.data?.image
  return (
    <SettingsSection title={m.wa_scan_title()}>
      <Container className="flex flex-wrap items-start gap-6">
        {query.error ? (
          <Alert variant="error">{toApiError(query.error).message}</Alert>
        ) : image ? (
          <img src={image} alt={m.wa_scan_title()} className="size-64 rounded-md bg-white p-2" />
        ) : (
          <Skeleton className="size-64" />
        )}
        <ol className="flex min-w-0 flex-1 list-decimal flex-col gap-2 ps-5">
          {[m.wa_scan_1(), m.wa_scan_2(), m.wa_scan_3()].map((step) => (
            <li key={step}>
              <Text size="small">{step}</Text>
            </li>
          ))}
        </ol>
      </Container>
    </SettingsSection>
  )
}
