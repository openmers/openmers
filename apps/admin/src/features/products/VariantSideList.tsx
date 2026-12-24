import { Container, cn, Input, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { m } from "../../paraglide/messages.js"
import { type ProductDetail, variantLabel } from "./productFormState"
import { findVariants, groupVariants } from "./variantGroups"

/** The product's variants next to the open one, grouped by the first option. */
export function VariantSideList({ product, current }: { product: ProductDetail; current: string }) {
  const [q, setQ] = useState("")
  const { publicId: productId, options } = product
  const by = options.length > 1 ? (options[0]?.code ?? null) : null
  const groups = groupVariants(findVariants(product.variants, options, q), options, by)
  return (
    <Container className="flex flex-col gap-3">
      <Input
        type="search"
        size="small"
        aria-label={m.search_variants()}
        placeholder={m.search_variants()}
        value={q}
        onChange={(event) => setQ(event.target.value)}
      />
      <nav aria-label={m.variants()} className="flex max-h-96 flex-col gap-1 overflow-y-auto">
        {groups.map((group) => (
          <div key={group.key} className="flex flex-col gap-1">
            {group.label ? (
              <Text size="small" weight="plus">
                {group.label}
              </Text>
            ) : null}
            {group.variants.map((variant) => (
              <Link
                key={variant.publicId}
                to="/products/$productId/variants/$variantId"
                params={{ productId, variantId: variant.publicId }}
                aria-current={variant.publicId === current ? "page" : undefined}
                className={cn(
                  "text-sm rounded-md px-2 py-1 hover:bg-accent",
                  variant.publicId === current && "bg-accent",
                )}
              >
                {variantLabel(variant, options) || variant.sku}
              </Link>
            ))}
          </div>
        ))}
      </nav>
    </Container>
  )
}
