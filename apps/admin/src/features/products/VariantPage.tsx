import { Alert, Button, Container, Heading, SkeletonCard, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { PageColumns } from "../shell/PageColumns"
import { usePageTitle } from "../shell/usePageTitle"
import { ChangeUnitFactorDialog } from "./ChangeUnitFactorDialog"
import { DeleteVariantDialog } from "./DeleteVariantDialog"
import { type ProductDetail, variantLabel } from "./productFormState"
import { QuantityPricesCard } from "./QuantityPricesCard"
import { SetContentsDialog } from "./SetContentsDialog"
import { useVariantForm } from "./useVariantForm"
import { VariantPriceCard } from "./VariantPriceCard"
import { VariantSideList } from "./VariantSideList"

/** One variant of a product: its details, price, stock and the other variants beside it. */
export function VariantPage({ productId, variantId }: { productId: string; variantId: string }) {
  const query = useQuery(rpc.admin.products.get.queryOptions({ input: { publicId: productId } }))
  const languages = useShopLanguages()
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const categories = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: canWrite,
  })
  const product = query.data
  const variant = product?.variants.find((item) => item.publicId === variantId)
  const title = mainTranslation(product?.translations ?? [], languages)?.name ?? productId
  usePageTitle(product ? title : null)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!product || (canWrite && categories.isPending)) return <SkeletonCard className="h-48" />
  const back = (
    <Link
      to="/products/$productId"
      params={{ productId }}
      className="text-sm text-link hover:underline"
    >
      {m.back_to({ title })}
    </Link>
  )
  if (!variant) {
    return (
      <Container className="flex flex-col gap-3">
        <Text>{m.this_variant_is_no_longer_there()}</Text>
        {back}
      </Container>
    )
  }

  return (
    <PageColumns
      main={
        <>
          <Container className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-col gap-1">
              {back}
              <Heading level="h1">{variantLabel(variant, product.options) || variant.sku}</Heading>
            </div>
            {canWrite ? (
              <div className="flex flex-wrap gap-2">
                <SetContentsDialog variant={variant} />
                <ChangeUnitFactorDialog variantId={variant.publicId} sku={variant.sku} />
                <DeleteVariantDialog productId={productId} variant={variant} />
              </div>
            ) : null}
          </Container>
          {categories.error ? (
            <Alert variant="error">{toApiError(categories.error).message}</Alert>
          ) : null}
          <VariantPriceCard key={variant.publicId} variant={variant} />
          <QuantityPricesCard key={`${variant.publicId}:quantity`} variantId={variant.publicId} />
          <Details
            // a saved variant starts again from what was stored
            key={`${variant.publicId}:${variant.version}`}
            product={product}
            variant={variant}
            // without the list the variant's own category is still shown
            taxCategories={
              categories.data?.items ?? [
                { code: variant.taxCategoryCode, name: variant.taxCategoryCode },
              ]
            }
            disabled={!canWrite}
          />
        </>
      }
      aside={
        product.variants.length > 1 ? (
          <VariantSideList product={product} current={variantId} />
        ) : undefined
      }
    />
  )
}

function Details({
  product,
  variant,
  taxCategories,
  disabled,
}: {
  product: ProductDetail
  variant: ProductDetail["variants"][number]
  taxCategories: { code: string; name: string }[]
  disabled: boolean
}) {
  const form = useVariantForm({
    productId: product.publicId,
    options: product.options,
    taxCategories,
    variant,
    disabled,
  })
  return (
    <Container>
      <form className="flex flex-col gap-3" onSubmit={form.submit} noValidate>
        <Heading level="h2">{m.details()}</Heading>
        {form.fields}
        {disabled ? null : (
          <Button type="submit" className="self-end" isLoading={form.pending}>
            {m.save()}
          </Button>
        )}
      </form>
    </Container>
  )
}
