import type { CatalogCtx, ProductVariantInput } from "../products/types"

type GoodsInput = Pick<ProductVariantInput, "cost" | "originCountry" | "hsCode" | "unitMeasure">

/** Cost, customs and unit measure columns; a field not given is left out. The cost keeps its currency. */
export function goodsFields(input: GoodsInput, channel: CatalogCtx["channel"]) {
  const { cost, originCountry, hsCode, unitMeasure } = input
  return {
    ...(cost === undefined
      ? {}
      : { cost, costCurrency: cost === null ? null : channel.defaultCurrency }),
    ...(originCountry === undefined ? {} : { originCountry }),
    ...(hsCode === undefined ? {} : { hsCode }),
    ...(unitMeasure === undefined ? {} : { unitMeasure }),
  }
}
