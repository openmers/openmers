import { Button, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { ServiceKeyForm } from "../serviceKeys/ServiceKeyForm"
import type { ApprovalCall } from "./ApprovalCard"

/** The agent asks for a key: the value goes from this form to the server and past the chat. */
export function KeyRequestCard(props: {
  call: ApprovalCall
  busy?: boolean
  /** The key is stored; the agent's call may go on. */
  onSaved: (callId: string) => void
  onRefuse: (callId: string) => void
}) {
  const { call, busy, onSaved, onRefuse } = props
  const input = call.parsedInput ?? {}
  const name = String(input.name ?? "")
  const hosts = Array.isArray(input.hosts) ? input.hosts.map(String) : []
  const keys = useQuery(rpc.admin.serviceKeys.list.queryOptions({ input: {} }))
  // the same hosts, so nothing new is agreed to by using it again
  const saved = keys.data?.items.find(
    (key) => key.name === name && hosts.every((host) => key.hosts.includes(host)),
  )
  return (
    <section
      aria-label={m.key_for({ hosts: hosts.join(", ") })}
      className="flex flex-col gap-3 rounded-lg border bg-card p-3"
    >
      <Text size="small">{String(input.reason ?? "")}</Text>
      <ServiceKeyForm
        name={name}
        hosts={hosts}
        disabled={busy}
        onSaved={() => onSaved(call.callId)}
      >
        {saved ? (
          <Button
            type="button"
            size="small"
            variant="secondary"
            disabled={busy}
            onClick={() => onSaved(call.callId)}
          >
            {saved.ending ? m.use_the_saved_key({ ending: saved.ending }) : m.use_the_saved_key_2()}
          </Button>
        ) : null}
        <Button
          type="button"
          size="small"
          variant="transparent"
          disabled={busy}
          onClick={() => onRefuse(call.callId)}
        >
          {m.do_not_share()}
        </Button>
      </ServiceKeyForm>
    </section>
  )
}
