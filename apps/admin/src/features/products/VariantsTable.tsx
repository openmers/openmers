import {
  Alert,
  Container,
  Heading,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { ChangeUnitFactorDialog } from "./ChangeUnitFactorDialog"
import { DeleteVariantDialog } from "./DeleteVariantDialog"
import { EditOptionsDialog } from "./EditOptionsDialog"
import { type ProductDetail, variantLabel } from "./productFormState"
import { SetContentsDialog } from "./SetContentsDialog"
import { VariantDialog } from "./VariantDialog"

/** Variant list with add, edit, delete, set contents and the unit factor change; writes need `products:write`. */
export function VariantsTable({
  product,
}: {
  product: Pick<ProductDetail, "publicId" | "version" | "variants" | "options">
}) {
  const { publicId: productId, variants, options } = product
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const categories = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: canWrite,
  })
  const taxCategories = categories.data?.items ?? []

  return (
    <Container className="flex flex-col gap-3 px-0">
      <div className="flex items-center justify-between gap-3 px-6">
        <Heading level="h3">Variants</Heading>
        {canWrite ? (
          <div className="flex gap-2">
            <EditOptionsDialog product={product} />
            <VariantDialog
              productId={productId}
              options={options}
              taxCategories={taxCategories}
              disabled={categories.isPending}
            />
          </div>
        ) : null}
      </div>
      {categories.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(categories.error).message}
        </Alert>
      ) : null}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHeaderCell>SKU</TableHeaderCell>
            <TableHeaderCell>Options</TableHeaderCell>
            <TableHeaderCell>Tax category</TableHeaderCell>
            <TableHeaderCell>Fulfillment</TableHeaderCell>
            {canWrite ? <TableHeaderCell /> : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {variants.map((variant) => (
            <TableRow key={variant.publicId}>
              <TableCell>
                {variant.sku}
                {variant.components?.length ? (
                  <Text size="small" className="text-muted-foreground">
                    Set: {variant.components.map((c) => `${c.quantity} × ${c.sku}`).join(", ")}
                  </Text>
                ) : null}
              </TableCell>
              <TableCell>{variantLabel(variant, options) || "-"}</TableCell>
              <TableCell>{variant.taxCategoryCode}</TableCell>
              <TableCell>{variant.giftCard ? "gift card" : variant.fulfillmentType}</TableCell>
              {canWrite ? (
                <TableCell className="text-right">
                  <div className="flex flex-wrap justify-end gap-2">
                    <VariantDialog
                      productId={productId}
                      options={options}
                      taxCategories={taxCategories}
                      variant={variant}
                      disabled={categories.isPending}
                    />
                    <SetContentsDialog variant={variant} />
                    <ChangeUnitFactorDialog variantId={variant.publicId} sku={variant.sku} />
                    <DeleteVariantDialog productId={productId} variant={variant} />
                  </div>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Container>
  )
}
