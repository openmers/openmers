import { createFileRoute } from "@tanstack/react-router"
import { GithubAppPage } from "../../../../features/storeApps/GithubAppPage"

export const Route = createFileRoute("/_app/settings/apps/github")({
  component: GithubAppPage,
})
