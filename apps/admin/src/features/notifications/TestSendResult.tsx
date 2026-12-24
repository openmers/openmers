import { Alert } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

export function TestSendResult({
  status,
  error,
}: {
  status: "sent" | "skipped_no_provider" | "failed"
  error?: string
}) {
  if (status === "sent") return <Alert variant="success">{m.test_e_mail_sent_to_you()}</Alert>
  if (status === "skipped_no_provider") {
    return <Alert variant="warning">{m.no_e_mail_provider_is_configured_so_nothing()}</Alert>
  }
  return <Alert variant="error">{m.test_send_failed({ detail: error ? `: ${error}` : "." })}</Alert>
}
