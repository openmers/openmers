import { createFileRoute } from "@tanstack/react-router"
import { CreatePriceListPage } from "../../../../features/prices/CreatePriceListPage"

export const Route = createFileRoute("/_app/settings/prices/new")({
  component: CreatePriceListPage,
})
