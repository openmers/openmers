import { createFileRoute } from "@tanstack/react-router"
import { LaunchPage } from "../../../features/launches/LaunchPage"

export const Route = createFileRoute("/_app/launches/new")({
  component: () => <LaunchPage />,
})
