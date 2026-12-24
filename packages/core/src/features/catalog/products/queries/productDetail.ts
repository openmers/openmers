import type { VariantComponent } from "../../variants/components"
import type { ProductStatus, UnitMeasure } from "../types"
import type { ProductFacetValueDetail } from "./facetValues"

export type ProductTranslationDetail = {
  lang: string
  name: string
  slug: string
  description: string | null
  seoTitle: string | null
  seoDescription: string | null
}

export type ProductOptionDetail = {
  code: string
  position: number
  name: string
  values: Array<{ code: string; position: number; name: string }>
}

export type ProductVariantDetail = {
  publicId: string
  sku: string
  barcode: string | null
  taxCategoryCode: string
  weight: number | null
  length: number | null
  width: number | null
  height: number | null
  trackInventory: boolean
  allowBackorder: boolean
  backorderFloor: number | null
  minOrderQty: number | null
  orderMultiple: number | null
  fulfillmentType: "physical" | "digital"
  giftCard: boolean
  leadTimeDays: number | null
  cost: number | null
  costCurrency: string | null
  originCountry: string | null
  hsCode: string | null
  unitMeasure: UnitMeasure | null
  customFields: Record<string, unknown> | null
  version: number
  optionValues: Array<{ option: string; value: string }>
  facetValues: ProductFacetValueDetail[]
  channels: string[]
  /** What the variant contains when it is a set. */
  components: VariantComponent[]
}

export type ProductDetail = {
  publicId: string
  version: number
  status: ProductStatus
  publishAt: number | null
  robots: string | null
  vendor: string | null
  productType: string | null
  googleCategory: string | null
  tags: string[]
  personalization: Record<string, unknown> | null
  withdrawalExemptKind: string | null
  customFields: Record<string, unknown> | null
  metadata: Record<string, unknown> | null
  privateMetadata: Record<string, unknown> | null
  createdAt: number
  updatedAt: number
  translations: ProductTranslationDetail[]
  options: ProductOptionDetail[]
  variants: ProductVariantDetail[]
  facetValues: ProductFacetValueDetail[]
  channels: string[]
}
