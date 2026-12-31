import {
  Alert,
  Button,
  Container,
  Heading,
  SkeletonCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
} from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { AgentForm } from "./AgentForm"
import { AgentList } from "./AgentList"
import { TemplatesGallery } from "./TemplatesGallery"

type Tab = "outbound" | "inbound" | "custom" | "templates"

/** Agents: channel-scoped agent configuration plus the built-in template catalog. */
export function AgentsPage() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canUse = can("agent:use")
  const [tab, setTab] = useState<Tab>("outbound")
  const [creating, setCreating] = useState(false)

  const listQuery = useQuery({
    ...rpc.admin.agents.list.queryOptions(),
    enabled: canUse,
  })
  const templatesQuery = useQuery({
    ...rpc.admin.agents.templates.queryOptions(),
    enabled: canUse,
  })
  const invalidate = () => queryClient.invalidateQueries({ queryKey: rpc.admin.agents.list.key() })

  if (!canUse) {
    return <Alert variant="error">{m.you_do_not_have_permission_for_this_action()}</Alert>
  }
  if (listQuery.error) return <Alert variant="error">{toApiError(listQuery.error).message}</Alert>
  if (templatesQuery.error) {
    return <Alert variant="error">{toApiError(templatesQuery.error).message}</Alert>
  }
  if (!listQuery.data || !templatesQuery.data) return <SkeletonCard className="h-32" />

  const agents = listQuery.data.items
  const outbound = agents.filter((agent) => agent.triggerKind !== "event")
  const inbound = agents.filter((agent) => agent.triggerKind === "event")
  const custom = agents.filter((agent) => agent.source === "custom")

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h2">{m.agents()}</Heading>
          <Text size="small" className="text-muted-foreground">
            {m.configure_store_agents_for_scheduled_event_driven_and()}
          </Text>
        </div>
        <div className="flex gap-2">
          <Button
            type="button"
            size="small"
            variant="secondary"
            onClick={() => setTab("templates")}
          >
            {m.browse_templates()}
          </Button>
          <Button
            type="button"
            size="small"
            onClick={() => {
              setCreating(true)
              setTab("custom")
            }}
          >
            <Plus aria-hidden />
            {m.new_agent_2()}
          </Button>
        </div>
      </div>

      {creating ? (
        <AgentForm
          onCancel={() => setCreating(false)}
          onSaved={() => {
            setCreating(false)
            void invalidate()
          }}
        />
      ) : null}

      <Tabs value={tab} onValueChange={(value) => setTab(value as Tab)}>
        <TabsList aria-label={m.agents()}>
          <TabsTrigger value="outbound">{m.outbound()}</TabsTrigger>
          <TabsTrigger value="inbound">{m.inbound()}</TabsTrigger>
          <TabsTrigger value="custom">{m.custom()}</TabsTrigger>
          <TabsTrigger value="templates">{m.templates()}</TabsTrigger>
        </TabsList>
        <TabsContent value="outbound" className="pt-3">
          <AgentList items={outbound} onChanged={() => void invalidate()} />
        </TabsContent>
        <TabsContent value="inbound" className="pt-3">
          <AgentList items={inbound} onChanged={() => void invalidate()} />
        </TabsContent>
        <TabsContent value="custom" className="pt-3">
          <AgentList items={custom} onChanged={() => void invalidate()} />
        </TabsContent>
        <TabsContent value="templates" className="pt-3">
          <TemplatesGallery items={templatesQuery.data.items} onChanged={() => void invalidate()} />
        </TabsContent>
      </Tabs>
    </Container>
  )
}
