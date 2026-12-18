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
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { ChangeUnitFactorDialog } from "./ChangeUnitFactorDialog"
import { DeleteVariantDialog } from "./DeleteVariantDialog"
import type { ProductDetail } from "./productFormState"
import { VariantDialog } from "./VariantDialog"

/** Variant list with add, edit, delete and the unit factor change; writes need `products:write`. */
export function VariantsTable({
  productId,
  variants,
  options,
}: {
  productId: string
  variants: ProductDetail["variants"]
  options: ProductDetail["options"]
}) {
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
          <VariantDialog
            productId={productId}
            options={options}
            taxCategories={taxCategories}
            disabled={categories.isPending}
          />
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
              <TableCell>{variant.sku}</TableCell>
              <TableCell>
                {variant.optionValues.map((o) => `${o.option}: ${o.value}`).join(", ") || "-"}
              </TableCell>
              <TableCell>{variant.taxCategoryCode}</TableCell>
              <TableCell>{variant.fulfillmentType}</TableCell>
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
