import { useQueries, useQuery } from "@tanstack/react-query"
import { rpc } from "../../../lib/api"
import type { ProductDetail } from "../productFormState"

// shortcut: one read per option value, values past this one show the product's own picture.
const MAX_VALUES = 30

type Chosen = { option: string; value: string }

/** The picture shoppers see for a variant: that of one of its option values, or the product's first. */
export function useVariantPictures({
  publicId,
  options,
}: Pick<ProductDetail, "publicId" | "options">) {
  const values = options
    .flatMap((option) => option.values.map((value) => ({ option: option.code, value: value.code })))
    .slice(0, MAX_VALUES)
  // a product that is not stored has none
  const enabled = publicId !== ""
  const main = useQuery({
    ...rpc.admin.products.media.get.queryOptions({ input: { publicId } }),
    enabled,
  })
  const own = useQueries({
    queries: values.map((optionValue) => ({
      ...rpc.admin.products.media.get.queryOptions({ input: { publicId, optionValue } }),
      enabled,
    })),
  })
  const first = (data: typeof main.data) =>
    data?.images.find((item) => !item.video)?.image.url ?? null
  return (chosen: readonly Chosen[]): string | null => {
    for (const { option, value } of chosen) {
      const at = values.findIndex((item) => item.option === option && item.value === value)
      const url = first(own[at]?.data)
      if (url) return url
    }
    return first(main.data)
  }
}

export type PictureOf = ReturnType<typeof useVariantPictures>
