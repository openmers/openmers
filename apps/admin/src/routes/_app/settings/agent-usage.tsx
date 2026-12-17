import { createFileRoute } from "@tanstack/react-router"
import { AgentUsagePage } from "../../../features/agentUsage/AgentUsagePage"

export const Route = createFileRoute("/_app/settings/agent-usage")({
  component: AgentUsagePage,
})
