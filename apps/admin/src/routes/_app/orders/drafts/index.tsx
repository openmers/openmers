import { createFileRoute } from "@tanstack/react-router"
import { DraftOrdersPage } from "../../../../features/draftOrders/DraftOrdersPage"

export const Route = createFileRoute("/_app/orders/drafts/")({ component: DraftOrdersPage })
