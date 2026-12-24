import { createFileRoute } from "@tanstack/react-router"
import { AgentMemoryPage } from "../../../../features/agentMemory/AgentMemoryPage"

export const Route = createFileRoute("/_app/settings/agent-memory/")({
  component: () => <AgentMemoryPage />,
})
