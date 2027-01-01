import { createFileRoute } from "@tanstack/react-router"
import { ProductEdit } from "../../../features/products/ProductEdit"

export const Route = createFileRoute("/_app/products/$productId")({
  /** `variant`: the one that is open. */
  validateSearch: (search: Record<string, unknown>): { variant?: string } =>
    typeof search.variant === "string" ? { variant: search.variant } : {},
  component: function ProductRoute() {
    const { productId } = Route.useParams()
    return <ProductEdit id={productId} />
  },
})
