import { createFileRoute } from "@tanstack/react-router"
import { LaunchesPage } from "../../../features/launches/LaunchesPage"

export const Route = createFileRoute("/_app/launches/")({
  component: () => <LaunchesPage />,
})
