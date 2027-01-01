export { toSlug } from "@openmers/contract/slug"
export { catalogEvents, PRODUCT_CHANGED } from "./events"
export {
  PRODUCT_IMPORT_MAX_ROWS,
  type ProductCsvEntry,
  type ProductCsvParseResult,
  type ProductCsvRowError,
  parseProductCsv,
} from "./import/parseCsv"
export {
  type ProductUpsertPreviewResult,
  previewUpsertMany,
} from "./import/previewUpsertMany"
export {
  findUnknownTaxCategories,
  type UnknownTaxCategory,
} from "./import/unknownTaxCategories"
export {
  type ProductUpsertResult,
  type ProductUpsertStatus,
  UPSERT_MAX_ENTRIES,
  upsertMany,
} from "./import/upsertMany"
export { assertHasVariant } from "./products/assertHasVariant"
export { assertOptionCombinations } from "./products/assertOptionCombinations"
export { createProduct } from "./products/createProduct"
export { deleteProduct } from "./products/deleteProduct"
export { duplicateProduct } from "./products/duplicateProduct"
export {
  getProductMedia,
  type ProductMediaItem,
  setProductMedia,
} from "./products/productMedia"
export { publishDueProducts } from "./products/publishDueProducts"
export {
  getProduct,
  type ProductDetail,
  type ProductFacetValueDetail,
  type ProductOptionDetail,
  type ProductTranslationDetail,
  type ProductVariantDetail,
} from "./products/queries/getProduct"
export {
  firstAssetKeys,
  type ListProductsInput,
  listProducts,
  listProductsQuery,
  PRODUCT_PAGE_DEFAULT,
  PRODUCT_PAGE_MAX,
  type ProductListItem,
  productPageSize,
} from "./products/queries/listProducts"
export { productLabels } from "./products/queries/productLabels"
export { usedOptions } from "./products/queries/usedOptions"
export {
  getRelatedProducts,
  MAX_RELATED_PRODUCTS,
  type SetRelatedProductsInput,
  setRelatedProducts,
} from "./products/related"
export { type SetProductOptionsInput, setProductOptions } from "./products/setProductOptions"
export { reindexJob } from "./products/statements"
export {
  type AddVariantInput,
  type CatalogCtx,
  CatalogError,
  type CatalogErrorCode,
  type CreateProductInput,
  type FacetValueInput,
  type ProductOptionInput,
  type ProductPatch,
  type ProductStatus,
  type ProductTranslationInput,
  type ProductVariantInput,
  type UpdateProductInput,
  type UpdateVariantInput,
  type VariantPatch,
} from "./products/types"
export { updateProduct } from "./products/updateProduct"
export { addVariant } from "./variants/addVariant"
export type { VariantComponent } from "./variants/components"
export { removeVariant } from "./variants/removeVariant"
export {
  MAX_SET_COMPONENTS,
  type SetComponentsInput,
  setVariantComponents,
} from "./variants/setComponents"
export { updateVariant } from "./variants/updateVariant"
