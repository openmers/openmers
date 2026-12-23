import { createFileRoute } from "@tanstack/react-router"
import { VariantPage } from "../../../../../features/products/VariantPage"

export const Route = createFileRoute("/_app/products/$productId_/variants/$variantId")({
  component: function VariantRoute() {
    return <VariantPage {...Route.useParams()} />
  },
})
