import { createFileRoute } from "@tanstack/react-router"
import { ThemePage } from "../../../../features/themes/ThemePage"

export const Route = createFileRoute("/_app/settings/theme/")({
  component: ThemePage,
})
