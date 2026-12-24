import { Badge, createDataTableColumnHelper, StatusBadge } from "@openmers/ui"
import { ScheduledBadge } from "../../components/ScheduledBadge"
import { formatDate, formatMoney } from "../../lib/format"
import { type ProductStatus, statusColor, statusLabel } from "./productFormState"

export type ProductRow = {
  publicId: string
  version: number
  name: string
  slug: string
  status: ProductStatus
  publishAt?: number | null
  updatedAt: number
  hasUnpricedVariant?: boolean
  thumbnailUrl?: string | null
  price?: { min: number; max: number; currency: string } | null
  variantCount?: number
  available?: number | null
}

function priceText({ price }: ProductRow): string {
  if (!price) return ""
  const low = formatMoney(price.min, price.currency)
  return price.min === price.max ? low : `${low} – ${formatMoney(price.max, price.currency)}`
}

function stockText({ available, variantCount = 1 }: ProductRow): string {
  if (available === undefined) return ""
  if (available === null) return "Not tracked"
  return variantCount > 1
    ? `${available} in stock for ${variantCount} variants`
    : `${available} in stock`
}

const column = createDataTableColumnHelper<ProductRow>()
export const productSelect = column.select()
export const productColumns = [
  column.display({
    id: "thumbnail",
    header: "Image",
    cell: ({ row }) => (
      <div className="size-10 overflow-hidden rounded-md border border-border bg-muted">
        {row.original.thumbnailUrl ? (
          <img
            src={row.original.thumbnailUrl}
            alt=""
            loading="lazy"
            className="size-full object-cover"
          />
        ) : null}
      </div>
    ),
  }),
  column.accessor("name", { header: "Name" }),
  column.accessor("slug", { header: "Slug" }),
  column.accessor("status", {
    header: "Status",
    cell: ({ row }) =>
      row.original.status === "draft" && row.original.publishAt ? (
        <ScheduledBadge at={row.original.publishAt} />
      ) : (
        <StatusBadge color={statusColor[row.original.status]}>
          {statusLabel[row.original.status]}
        </StatusBadge>
      ),
  }),
  column.display({
    id: "stock",
    header: "Stock",
    cell: ({ row }) => (
      <span className={(row.original.available ?? 1) <= 0 ? "text-fg-error" : undefined}>
        {stockText(row.original)}
      </span>
    ),
  }),
  column.display({
    id: "price",
    header: "Price",
    cell: ({ row }) => (
      <span className="flex items-center gap-2 whitespace-nowrap">
        {priceText(row.original)}
        {row.original.hasUnpricedVariant ? (
          <Badge color="orange" size="2xsmall">
            No price
          </Badge>
        ) : null}
      </span>
    ),
  }),
  column.accessor("updatedAt", {
    header: "Updated",
    cell: ({ row }) => formatDate(row.original.updatedAt),
  }),
]
