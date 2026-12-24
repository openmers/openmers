import { unguardCsvCell } from "../../../lib/csvGuard"
import { type CsvRecord, type ProductCsvRowError, readCsvRecords } from "../../../lib/csvRecords"
import type {
  CreateProductInput,
  FacetValueInput,
  ProductStatus,
  ProductTranslationInput,
} from "../products/types"

export type { ProductCsvRowError } from "../../../lib/csvRecords"

/**
 * Boundary limit for one import. A row that updates the product and sets its price and stock takes up
 * to 16 queries of the 1000 Cloudflare D1 allows per invocation.
 */
export const PRODUCT_IMPORT_MAX_ROWS = 50

/** One data row read from the CSV, with the physical line its record started on. */
export type ProductCsvEntry = {
  line: number
  input: CreateProductInput
  /** As written; the caller knows the currency and location they belong to. */
  price?: string
  stock?: string
}

export type ProductCsvParseResult = {
  entries: ProductCsvEntry[]
  errors: ProductCsvRowError[]
  /** Non-blank data records after the header, valid or not. */
  dataRows: number
}

const COLUMNS = new Set([
  "sku",
  "name",
  "slug",
  "lang",
  "description",
  "seotitle",
  "seodescription",
  "taxcategorycode",
  "status",
  "facetvalues",
  "vendor",
  "producttype",
  "googlecategory",
  "tags",
  "price",
  "stock",
])

const REQUIRED = ["sku", "name", "taxcategorycode"]

const STATUSES = new Set<string>(["draft", "active", "archived"] satisfies ProductStatus[])

function parseStatus(value: string): ProductStatus | ProductCsvRowError {
  const normalized = value.trim().toLowerCase()
  if (STATUSES.has(normalized)) return normalized as ProductStatus
  return { line: 0, message: `status must be draft, active or archived, got "${value}"` }
}

function parseFacetValues(value: string): FacetValueInput[] | ProductCsvRowError {
  const pairs = value
    .split("|")
    .map((pair) => pair.trim())
    .filter((pair) => pair !== "")
  const out: FacetValueInput[] = []
  for (const pair of pairs) {
    const separator = pair.indexOf(":")
    if (separator <= 0 || separator === pair.length - 1) {
      return { line: 0, message: `facet value must be facetCode:code, got "${pair}"` }
    }
    out.push({
      facetCode: pair.slice(0, separator).trim(),
      code: pair.slice(separator + 1).trim(),
    })
  }
  return out
}

function missingRequired(cells: Map<string, string>): string[] {
  return REQUIRED.filter((column) => (cells.get(column) ?? "") === "")
}

function toEntry(
  record: CsvRecord,
  header: Map<string, number>,
  columnCount: number,
  defaultLang: string,
): ProductCsvEntry | ProductCsvRowError {
  if (record.cells.length !== columnCount) {
    return {
      line: record.line,
      message: `expected ${columnCount} columns, got ${record.cells.length}`,
    }
  }
  const cells = new Map<string, string>()
  for (const [column, position] of header)
    cells.set(column, unguardCsvCell((record.cells[position] ?? "").trim()))

  const missing = missingRequired(cells)
  if (missing.length > 0) {
    return { line: record.line, message: `missing required field(s): ${missing.join(", ")}` }
  }

  const translation: ProductTranslationInput = {
    lang: cells.get("lang") || defaultLang,
    name: cells.get("name") ?? "",
  }
  const slug = cells.get("slug")
  if (slug) translation.slug = slug
  const description = cells.get("description")
  if (description) translation.description = description
  const seoTitle = cells.get("seotitle")
  if (seoTitle) translation.seoTitle = seoTitle
  const seoDescription = cells.get("seodescription")
  if (seoDescription) translation.seoDescription = seoDescription

  const entry: ProductCsvEntry = {
    line: record.line,
    input: {
      translations: [translation],
      variants: [
        {
          sku: cells.get("sku") ?? "",
          taxCategoryCode: cells.get("taxcategorycode") ?? "",
        },
      ],
    },
  }

  const price = cells.get("price")
  if (price) entry.price = price
  const stock = cells.get("stock")
  if (stock) entry.stock = stock

  const rawStatus = cells.get("status") ?? ""
  if (rawStatus !== "") {
    const status = parseStatus(rawStatus)
    if (typeof status !== "string") return { line: record.line, message: status.message }
    entry.input.status = status
  }

  const vendor = cells.get("vendor")
  if (vendor) entry.input.vendor = vendor
  const productType = cells.get("producttype")
  if (productType) entry.input.productType = productType
  const googleCategory = cells.get("googlecategory")
  if (googleCategory) entry.input.googleCategory = googleCategory
  const tags = cells.get("tags")
  if (tags) entry.input.tags = tags.split("|").flatMap((tag) => tag.trim() || [])

  const facets = cells.get("facetvalues")
  if (facets) {
    const parsed = parseFacetValues(facets)
    if (!Array.isArray(parsed)) return { line: record.line, message: parsed.message }
    entry.input.facetValues = parsed
  }
  return entry
}

/**
 * Parses product CSV text into `CreateProductInput` rows. The first non-blank record is the header;
 * header names are case-insensitive. Each bad row keeps its physical start line, and no row is
 * dropped silently. The caller still validates each input against the contract schema.
 */
export function parseProductCsv(text: string, defaultLang: string): ProductCsvParseResult {
  const { records, errors } = readCsvRecords(text)
  const headerRecord = records[0]
  if (!headerRecord) {
    if (errors.length > 0) return { entries: [], errors, dataRows: 0 }
    return { entries: [], errors: [{ line: 1, message: "header row is required" }], dataRows: 0 }
  }
  const columnCount = headerRecord.cells.length

  const header = new Map<string, number>()
  const unknown: string[] = []
  headerRecord.cells.forEach((raw, position) => {
    const column = raw.trim().toLowerCase()
    if (column === "") return
    if (!COLUMNS.has(column) || header.has(column)) {
      unknown.push(raw.trim())
      return
    }
    header.set(column, position)
  })
  if (unknown.length > 0) {
    errors.push({
      line: headerRecord.line,
      message: `unknown or duplicate column(s): ${unknown.join(", ")}`,
    })
  }
  const missing = REQUIRED.filter((column) => !header.has(column))
  if (missing.length > 0) {
    errors.push({
      line: headerRecord.line,
      message: `missing required column(s): ${missing.join(", ")}`,
    })
  }
  if (errors.length > 0) {
    return { entries: [], errors, dataRows: Math.max(0, records.length - 1) }
  }

  const entries: ProductCsvEntry[] = []
  for (const record of records.slice(1)) {
    const parsed = toEntry(record, header, columnCount, defaultLang)
    if ("input" in parsed) entries.push(parsed)
    else errors.push(parsed)
  }
  return { entries, errors, dataRows: records.length - 1 }
}
