import { createFileRoute } from "@tanstack/react-router"
import { LaunchPage } from "../../../features/launches/LaunchPage"

export const Route = createFileRoute("/_app/launches/new")({
  validateSearch: (search: Record<string, unknown>): { stays?: 1 } =>
    search.stays === 1 ? { stays: 1 } : {},
  component: function NewLaunchRoute() {
    return <LaunchPage stays={Route.useSearch().stays === 1} />
  },
})
