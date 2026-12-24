import { Alert } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"

/** What the customer asked for in place of the money, and how to give it before it is paid back. */
export function WantsInstead({
  data,
  state,
}: {
  data: { wantsInstead?: string | null; exchange: unknown }
  state: string
}) {
  if (!data.wantsInstead) return null
  const open = !data.exchange && (state === "requested" || state === "approved")
  return (
    <Alert variant="info">
      {m.the_customer_wants_an_exchange({
        wantsInstead: data.wantsInstead,
        detail: open ? m.start_it_below_receiving_the_return_without_it() : "",
      })}
    </Alert>
  )
}
