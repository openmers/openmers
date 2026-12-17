import { createFileRoute } from "@tanstack/react-router"
import { AgentDraftsPage } from "../../features/agentDrafts/AgentDraftsPage"

export const Route = createFileRoute("/_app/agent-drafts")({
  component: AgentDraftsPage,
})
