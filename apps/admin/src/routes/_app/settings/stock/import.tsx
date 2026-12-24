import { createFileRoute } from "@tanstack/react-router"
import { StockImportPage } from "../../../../features/stock/StockImportPage"

export const Route = createFileRoute("/_app/settings/stock/import")({
  component: StockImportPage,
})
