import { createFileRoute } from "@tanstack/react-router"
import { CreateMenuPage } from "../../../../features/menus/CreateMenuPage"

export const Route = createFileRoute("/_app/settings/menus/new")({
  component: CreateMenuPage,
})
