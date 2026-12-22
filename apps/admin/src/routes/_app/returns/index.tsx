import { createFileRoute } from "@tanstack/react-router"
import { ReturnsPage } from "../../../features/returns/ReturnsPage"

// The home page links here with `?status=requested`, its list of returns to answer.
export const Route = createFileRoute("/_app/returns/")({
  validateSearch: (search: Record<string, unknown>): { status?: "requested" } =>
    search.status === "requested" ? { status: "requested" } : {},
  component: ReturnsPage,
})
