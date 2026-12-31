import { Badge, Button, Text, toast } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useMutation } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { serverLabel } from "../../lib/serverText"
import { m } from "../../paraglide/messages.js"
import { type AgentTemplate, CATEGORY_LABELS, triggerSummary } from "./types"

type Props = {
  items: readonly AgentTemplate[]
  onChanged: () => void
}

export function TemplatesGallery({ items, onChanged }: Props) {
  const add = useMutation({
    mutationFn: (templateKey: string) => rpc.admin.agents.create({ templateKey }),
    onSuccess: (agent) => {
      toast.success(m.added({ name: agent.name }))
      onChanged()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((template) => (
        <article key={template.key} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
          <div className="flex items-center justify-between gap-2">
            <Text weight="plus">{serverLabel(template.name)}</Text>
            <Badge color="grey">{CATEGORY_LABELS[template.category]}</Badge>
          </div>
          <Text size="small" className="text-muted-foreground">
            {serverLabel(template.description)}
          </Text>
          <Text size="xsmall" className="text-muted-foreground">
            {m.tools({ template: triggerSummary(template), count: template.allowedTools.length })}
          </Text>
          <div className="mt-auto flex justify-end">
            <Button
              type="button"
              size="small"
              isLoading={add.isPending && add.variables === template.key}
              onClick={() => add.mutate(template.key)}
            >
              <Plus aria-hidden />
              {m.add_2()}
            </Button>
          </div>
        </article>
      ))}
    </div>
  )
}
