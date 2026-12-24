import type { ExportKind } from "./types"

/** Default page size while reading with a keyset cursor. */
export const EXPORT_PAGE = 1000

type Cell = string | number | null

export type ExportRow = { id: number; cells: Cell[] }

/** Reads one page after `after` (exclusive) for the given channel; ordered by `id`. */
export type RowLoader = (after: number, limit: number) => Promise<ExportRow[]>

export type CsvResult = { lines: string[]; rows: number; truncated: boolean }

export const HEADERS: Record<ExportKind, string[]> = {
  orders: [
    "Order",
    "Number",
    "State",
    "Payment",
    "Fulfillment",
    "Currency",
    "Subtotal net",
    "Tax",
    "Discount",
    "Shipping",
    "Total gross",
    "Customer",
    "Placed at",
    "Paid with store credit",
  ],
  order_lines: [
    "Line",
    "Order",
    "Number",
    "SKU",
    "Name",
    "Quantity",
    "Unit net",
    "Unit gross",
    "Currency",
    "Stock units",
    "Fulfillment",
  ],
  customers: [
    "Customer",
    "Email",
    "First name",
    "Last name",
    "Company",
    "Phone",
    "State",
    "Created at",
  ],
  stock: ["Variant", "SKU", "Location", "On hand", "Reserved", "Safety", "Sellable"],
  // Same names the product CSV import accepts, so an exported file re-imports unchanged. No stock: a file
  // imported hours later would undo the sales in between.
  products: [
    "sku",
    "name",
    "taxCategoryCode",
    "slug",
    "lang",
    "description",
    "seoTitle",
    "seoDescription",
    "status",
    "facetValues",
    "vendor",
    "productType",
    "googleCategory",
    "tags",
    "price",
  ],
  low_stock: ["Variant", "Product", "SKU", "Available"],
  top_customers: ["Customer", "Name", "Order count", "Total", "Currency"],
  promotions: [
    "Promotion",
    "Name",
    "Code",
    "One-time codes",
    "Enabled",
    "Starts at",
    "Ends at",
    "Used",
    "Usage limit",
    "Per customer limit",
    "Discount given",
    "Currency",
  ],
}
