import { createFileRoute } from "@tanstack/react-router"
import { CreateApiKeyPage } from "../../../../features/apiKeys/CreateApiKeyPage"

export const Route = createFileRoute("/_app/settings/api-keys/new")({
  component: CreateApiKeyPage,
})
