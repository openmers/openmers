import { createFileRoute } from "@tanstack/react-router"
import { LanguagesPage } from "../../../features/channels/LanguagesPage"

export const Route = createFileRoute("/_app/settings/languages")({
  component: LanguagesPage,
})
