import { Alert } from "@openmers/ui"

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
      The customer wants an exchange: {data.wantsInstead}.
      {open ? " Start it below; receiving the return without it pays the money back." : ""}
    </Alert>
  )
}
