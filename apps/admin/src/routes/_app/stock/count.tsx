import { createFileRoute } from "@tanstack/react-router"
import { StockCountPage } from "../../../features/stock/StockCountPage"

export const Route = createFileRoute("/_app/stock/count")({ component: StockCountPage })
