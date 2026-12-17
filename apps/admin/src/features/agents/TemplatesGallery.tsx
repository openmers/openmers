import { Badge, Button, Text, toast } from "@openmers/ui"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { type AgentTemplate, triggerSummary } from "./types"

type Props = {
  items: readonly AgentTemplate[]
  onChanged: () => void
}

export function TemplatesGallery({ items, onChanged }: Props) {
  const add = useMutation({
    mutationFn: (templateKey: string) => rpc.admin.agents.create({ templateKey }),
    onSuccess: (agent) => {
      toast.success(`Added ${agent.name}`)
      onChanged()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((template) => (
        <article key={template.key} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <Text weight="plus">{template.name}</Text>
            <Badge color="grey" size="2xsmall">
              {template.category}
            </Badge>
          </div>
          <Text size="small" className="text-muted-foreground">
            {template.description}
          </Text>
          <Text size="xsmall" className="text-muted-foreground">
            {triggerSummary(template)} · {template.allowedTools.length} tools
          </Text>
          <div className="mt-auto flex justify-end">
            <Button
              type="button"
              size="small"
              isLoading={add.isPending && add.variables === template.key}
              onClick={() => add.mutate(template.key)}
            >
              Add
            </Button>
          </div>
        </article>
      ))}
    </div>
  )
}
