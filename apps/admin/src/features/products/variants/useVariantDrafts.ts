import { useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../../lib/api"
import type { FieldValues } from "../../customFields/fieldTypes"
import type { FacetValueRef } from "../../facets/facetsForm"
import type { ProductDetail } from "../productFormState"
import {
  buildVariantUpdate,
  toVariantValues,
  type VariantDetail,
  type VariantErrors,
  type VariantFormValues,
  variantErrorMessage,
} from "../variantFormState"

/** Stands for the id of a variant that is not stored yet. */
export const NEW_VARIANT = "new"

export type VariantDraft = {
  values: VariantFormValues
  facetValues: FacetValueRef[]
  customFields: FieldValues
}
type Kept = { base: VariantDetail; draft: VariantDraft; errors: VariantErrors }

const stored = (variant: VariantDetail): VariantDraft => ({
  values: toVariantValues(variant),
  facetValues: variant.facetValues ?? [],
  customFields: variant.customFields ?? {},
})
const same = (a: VariantDraft, b: VariantDraft) => JSON.stringify(a) === JSON.stringify(b)

/** Typed but unsaved details of a product's variants: going from one to another loses nothing. */
export function useVariantDrafts(
  product: Pick<ProductDetail, "publicId" | "options" | "variants">,
  onProblem: (variantId: string) => void,
) {
  const queryClient = useQueryClient()
  // `base` is what the first change was made on: a change by someone else in between is refused.
  const [kept, setKept] = useState<Record<string, Kept>>({})

  async function save(): Promise<boolean> {
    const open = Object.values(kept).filter(
      ({ base, draft }) =>
        !same(draft, stored(base)) &&
        product.variants.some((variant) => variant.publicId === base.publicId),
    )
    const refused: Record<string, Kept> = {}
    for (const item of open) {
      const { base, draft } = item
      const { patch, errors } = buildVariantUpdate(
        draft.values,
        draft.facetValues,
        product.options,
        draft.customFields,
      )
      if (Object.keys(errors).length > 0) {
        refused[base.publicId] = { ...item, errors }
        continue
      }
      try {
        await rpc.admin.products.variants.update({
          publicId: base.publicId,
          productPublicId: product.publicId,
          version: base.version,
          patch,
        })
      } catch (error) {
        refused[base.publicId] = { ...item, errors: { form: variantErrorMessage(error) } }
      }
    }
    if (open.length > 0) {
      // the stored values are there before the typed ones go
      await queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: product.publicId } }),
      })
    }
    setKept((now) => ({
      ...(now[NEW_VARIANT] ? { [NEW_VARIANT]: now[NEW_VARIANT] } : {}),
      ...refused,
    }))
    const [first] = Object.keys(refused)
    if (first) onProblem(first)
    return !first
  }

  return {
    save,
    draft: (variant: VariantDetail) => kept[variant.publicId]?.draft ?? stored(variant),
    errors: (variant: VariantDetail): VariantErrors => kept[variant.publicId]?.errors ?? {},
    /** Says why a variant was not written. */
    refuse: (variant: VariantDetail, errors: VariantErrors) =>
      setKept((now) => ({
        ...now,
        [variant.publicId]: {
          ...(now[variant.publicId] ?? { base: variant, draft: stored(variant) }),
          errors,
        },
      })),
    drop: (variantId: string) => setKept(({ [variantId]: _gone, ...rest }) => rest),
    change: (variant: VariantDetail, patch: Partial<VariantDraft>) =>
      setKept((now) => {
        const item = now[variant.publicId] ?? { base: variant, draft: stored(variant), errors: {} }
        return {
          ...now,
          [variant.publicId]: { ...item, draft: { ...item.draft, ...patch } },
        }
      }),
  }
}

export type VariantDrafts = ReturnType<typeof useVariantDrafts>
