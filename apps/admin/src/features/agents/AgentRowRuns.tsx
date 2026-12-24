import { Alert, Badge, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import type { AgentRun } from "./types"

const STATUS_COLOR: Record<AgentRun["status"], "green" | "red" | "orange" | "grey"> = {
  running: "orange",
  done: "green",
  failed: "red",
  awaiting_approval: "orange",
}

/** Latest run of one agent, shown as a small status line under its row. */
export function AgentRowRuns({ agentId }: { agentId: string }) {
  const runs = useQuery({
    ...rpc.admin.agents.runs.list.queryOptions({ input: { publicId: agentId, limit: 1 } }),
  })
  const latest = runs.data?.items[0]
  if (runs.error) {
    return <Alert variant="error">{toApiError(runs.error).message}</Alert>
  }
  if (!latest) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Text size="small" className="text-muted-foreground">
        {m.last_run()}
      </Text>
      <Badge color={STATUS_COLOR[latest.status]}>{latest.status}</Badge>
      {latest.summary ? (
        <Text size="small" className="max-w-80 truncate text-muted-foreground">
          {latest.summary}
        </Text>
      ) : null}
      {latest.sessionId ? (
        <Link
          to="/s/$sessionId"
          params={{ sessionId: latest.sessionId }}
          className="text-sm font-medium hover:underline"
        >
          {m.open_chat()}
        </Link>
      ) : null}
    </div>
  )
}
