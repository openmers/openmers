import { createFileRoute } from "@tanstack/react-router"
import { ThemeSectionPage } from "../../../../features/themes/ThemeSectionPage"

export const Route = createFileRoute("/_app/settings/theme/$section")({
  component: function Section() {
    const { section } = Route.useParams()
    return <ThemeSectionPage key={section} section={section} />
  },
})
