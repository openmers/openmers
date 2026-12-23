import { createFileRoute } from "@tanstack/react-router"
import { SuppliersPage } from "../../../features/stockOrders/SuppliersPage"

export const Route = createFileRoute("/_app/stock/suppliers")({ component: SuppliersPage })
