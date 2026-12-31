import { Badge, Button, Switch, Text, toast } from "@openmers/ui"
import { Pencil, Trash2 } from "@openmers/ui/icons"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AgentForm } from "./AgentForm"
import { AgentRowRuns } from "./AgentRowRuns"
import { type Agent, CATEGORY_LABELS, triggerSummary } from "./types"

type Props = {
  items: Agent[]
  onChanged: () => void
}

export function AgentList({ items, onChanged }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  if (items.length === 0) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.no_agents_yet()}
      </Text>
    )
  }
  return (
    <ul className="flex flex-col gap-2">
      {items.map((agent) => (
        <AgentRow
          key={agent.publicId}
          agent={agent}
          editing={editing === agent.publicId}
          onEdit={() => setEditing(agent.publicId)}
          onCloseEdit={() => setEditing(null)}
          onChanged={onChanged}
        />
      ))}
    </ul>
  )
}

function AgentRow({
  agent,
  editing,
  onEdit,
  onCloseEdit,
  onChanged,
}: {
  agent: Agent
  editing: boolean
  onEdit: () => void
  onCloseEdit: () => void
  onChanged: () => void
}) {
  const queryClient = useQueryClient()
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      rpc.admin.agents.update({ publicId: agent.publicId, enabled }),
    onSuccess: () => {
      toast.success(agent.enabled ? m.agent_disabled() : m.agent_enabled())
      onChanged()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: () => rpc.admin.agents.delete({ publicId: agent.publicId }),
    onSuccess: () => {
      toast.success(m.agent_deleted())
      onChanged()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const run = useMutation({
    mutationFn: () => rpc.admin.agents.run({ publicId: agent.publicId }),
    onSuccess: () => {
      toast.success(m.agent_run_started())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.agents.runs.list.key({ input: { publicId: agent.publicId } }),
      })
      onChanged()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (editing) {
    return (
      <li>
        <AgentForm
          agent={agent}
          onCancel={onCloseEdit}
          onSaved={() => {
            onCloseEdit()
            onChanged()
          }}
        />
      </li>
    )
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Text weight="plus">{agent.name}</Text>
          <Badge color="grey">{CATEGORY_LABELS[agent.category]}</Badge>
          <Badge color="grey">{triggerSummary(agent)}</Badge>
        </div>
        <Text size="small" className="text-muted-foreground">
          {m.allowed_tools({ count: agent.allowedTools.length })}
        </Text>
        <AgentRowRuns agentId={agent.publicId} />
      </div>
      <div className="flex items-center gap-2">
        <Switch
          aria-label={m.enable({ name: agent.name })}
          checked={agent.enabled}
          disabled={toggle.isPending}
          onCheckedChange={(enabled) => toggle.mutate(enabled)}
        />
        <Button
          type="button"
          size="small"
          variant="secondary"
          isLoading={run.isPending}
          disabled={!agent.enabled}
          onClick={() => run.mutate()}
        >
          {m.run_now()}
        </Button>
        <Button type="button" size="small" variant="secondary" onClick={onEdit}>
          <Pencil aria-hidden />
          {m.edit()}
        </Button>
        <Button
          type="button"
          size="small"
          variant="secondary"
          isLoading={remove.isPending}
          onClick={() => remove.mutate()}
        >
          <Trash2 aria-hidden />
          {m.delete()}
        </Button>
      </div>
    </li>
  )
}
