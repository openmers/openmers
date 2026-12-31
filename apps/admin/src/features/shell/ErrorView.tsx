import { Alert, Button } from "@openmers/ui"
import { RefreshCw } from "@openmers/ui/icons"
import type { ErrorComponentProps } from "@tanstack/react-router"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

/** Route error boundary: shows the mapped message only; raw server text never reaches the UI. */
export function ErrorView({ error, reset }: ErrorComponentProps) {
  return (
    <div className="flex flex-col items-start gap-3 p-6">
      <Alert variant="error" role="alert">
        {toApiError(error).message}
      </Alert>
      <Button variant="secondary" onClick={reset}>
        <RefreshCw aria-hidden />
        {m.try_again()}
      </Button>
    </div>
  )
}
