import { createFileRoute, redirect } from "@tanstack/react-router"

/** A variant's address: the product's page with that variant open. */
export const Route = createFileRoute("/_app/products/$productId_/variants/$variantId")({
  beforeLoad: ({ params: { productId, variantId }, search }) => {
    throw redirect({
      to: "/products/$productId",
      params: { productId },
      search: { ...search, variant: variantId },
      replace: true,
    })
  },
})
