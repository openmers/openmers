import {
  Button,
  Checkbox,
  Heading,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Text,
  Textarea,
  toast,
} from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { useMemo, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { AGENT_TOOL_OPTIONS } from "./agentTools"
import {
  AGENT_CATEGORIES,
  AGENT_EVENT_TOPICS,
  type Agent,
  type AgentCategory,
  type AgentTriggerKind,
  CATEGORY_LABELS,
  TRIGGER_LABELS,
} from "./types"

type Props = {
  agent?: Agent
  onCancel: () => void
  onSaved: (agent: Agent) => void
}

/** Create a custom agent or edit an existing one. */
export function AgentForm({ agent, onCancel, onSaved }: Props) {
  const [name, setName] = useState(agent?.name ?? "")
  const [category, setCategory] = useState<AgentCategory>(agent?.category ?? "Content")
  const [triggerKind, setTriggerKind] = useState<AgentTriggerKind>(agent?.triggerKind ?? "manual")
  const [cron, setCron] = useState(agent?.cron ?? "")
  const [event, setEvent] = useState(agent?.event ?? "")
  const [instructions, setInstructions] = useState(agent?.instructions ?? "")
  const [tools, setTools] = useState<string[]>(agent?.allowedTools ?? [])
  const [filter, setFilter] = useState("")

  const toolOptions = useMemo(() => {
    const needle = filter.trim().toLowerCase()
    if (!needle) return AGENT_TOOL_OPTIONS
    return AGENT_TOOL_OPTIONS.filter((tool) => tool.toLowerCase().includes(needle))
  }, [filter])

  const save = useMutation({
    mutationFn: () => {
      const trigger =
        triggerKind === "schedule"
          ? { triggerKind, cron: cron.trim(), event: null }
          : triggerKind === "event"
            ? { triggerKind, cron: null, event: event.trim() }
            : { triggerKind, cron: null, event: null }
      const payload = {
        name: name.trim(),
        category,
        ...trigger,
        instructions: instructions.trim(),
        allowedTools: tools,
      }
      return agent
        ? rpc.admin.agents.update({ publicId: agent.publicId, ...payload })
        : rpc.admin.agents.create(payload)
    },
    onSuccess: (saved) => {
      toast.success(agent ? m.agent_updated() : m.agent_created())
      onSaved(saved)
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  const valid =
    name.trim().length > 0 &&
    instructions.trim().length > 0 &&
    (triggerKind !== "schedule" || cron.trim().length > 0) &&
    (triggerKind !== "event" || event.trim().length > 0)

  return (
    <form
      className="flex flex-col gap-3 rounded-md border p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) save.mutate()
      }}
    >
      <Heading level="h3">{agent ? m.edit_agent() : m.new_agent()}</Heading>
      <div className="flex flex-col gap-1">
        <Label htmlFor="agent-name">{m.name()}</Label>
        <Input
          id="agent-name"
          maxLength={120}
          value={name}
          onChange={(input) => setName(input.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="agent-category">{m.category()}</Label>
        <Select value={category} onValueChange={(value) => setCategory(value as AgentCategory)}>
          <SelectTrigger id="agent-category">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AGENT_CATEGORIES.map((item) => (
              <SelectItem key={item} value={item}>
                {CATEGORY_LABELS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="agent-trigger">{m.trigger()}</Label>
        <Select
          value={triggerKind}
          onValueChange={(value) => setTriggerKind(value as AgentTriggerKind)}
        >
          <SelectTrigger id="agent-trigger">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.keys(TRIGGER_LABELS) as AgentTriggerKind[]).map((item) => (
              <SelectItem key={item} value={item}>
                {TRIGGER_LABELS[item]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {triggerKind === "schedule" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="agent-cron">{m.cron_5_fields()}</Label>
          <Input
            id="agent-cron"
            maxLength={100}
            placeholder="0 9 * * 1"
            value={cron}
            onChange={(input) => setCron(input.target.value)}
          />
        </div>
      ) : null}
      {triggerKind === "event" ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="agent-event">{m.event()}</Label>
          <Select value={event} onValueChange={setEvent}>
            <SelectTrigger id="agent-event">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AGENT_EVENT_TOPICS.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <Label htmlFor="agent-instructions">{m.instructions()}</Label>
        <Textarea
          id="agent-instructions"
          maxLength={4000}
          rows={6}
          value={instructions}
          placeholder={m.what_should_this_agent_do()}
          onChange={(input) => setInstructions(input.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="agent-tool-filter">
          {m.allowed_tools_selected({ count: tools.length })}
        </Label>
        <Input
          id="agent-tool-filter"
          type="search"
          size="small"
          placeholder={m.filter_tools()}
          value={filter}
          onChange={(input) => setFilter(input.target.value)}
        />
        <div className="flex max-h-48 flex-col gap-1 overflow-y-auto rounded-md border p-2">
          {toolOptions.map((tool) => (
            <div key={tool} className="flex items-center gap-2">
              <Checkbox
                aria-label={tool}
                checked={tools.includes(tool)}
                onCheckedChange={(checked) =>
                  setTools((current) =>
                    checked ? [...current, tool] : current.filter((item) => item !== tool),
                  )
                }
              />
              <Text size="small">{tool}</Text>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" size="small" variant="secondary" onClick={onCancel}>
          {m.cancel()}
        </Button>
        <Button type="submit" size="small" isLoading={save.isPending} disabled={!valid}>
          {agent ? m.save() : m.create()}
        </Button>
      </div>
    </form>
  )
}
