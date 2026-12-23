import { createFileRoute } from "@tanstack/react-router"
import { DraftOrderNewPage } from "../../../../features/draftOrders/DraftOrderNewPage"

export const Route = createFileRoute("/_app/orders/drafts/new")({ component: DraftOrderNewPage })
