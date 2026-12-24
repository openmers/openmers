import { createFileRoute } from "@tanstack/react-router"
import { RedirectEditPage } from "../../../../features/redirects/RedirectEditPage"

export const Route = createFileRoute("/_app/settings/redirects/edit")({
  validateSearch: (search: Record<string, unknown>): { from: string } => ({
    from: typeof search.from === "string" ? search.from : "",
  }),
  component: function Edit() {
    return <RedirectEditPage from={Route.useSearch().from} />
  },
})
