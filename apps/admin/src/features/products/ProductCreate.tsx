import { Container, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { CustomFieldsCard } from "../customFields/CustomFieldsEditor"
import type { FieldValues } from "../customFields/fieldTypes"
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "./FacetValuesField"
import { useFacetValueOptions } from "./facetValueOptions"
import { ProductMedia } from "./media/ProductMedia"
import { useDraftMedia } from "./media/useDraftMedia"
import { ProductForm } from "./ProductForm"
import { showProblem } from "./pageSaves"
import {
  type CreateInput,
  emptyProduct,
  type FieldErrors,
  toCreateInput,
  validate,
} from "./productFormState"
import { optionsProblem } from "./productOptionsForm"
import { NewVariantsCard } from "./variants/NewVariantsCard"
import { useDraftVariants } from "./variants/useDraftVariants"

/** New product: its texts, its options, and price, stock and details of every variant. */
export function ProductCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const canWrite = can("products:write")
  const languages = useShopLanguages()
  const [values, setValues] = useState(() => emptyProduct(languages))
  const [customFields, setCustomFields] = useState<FieldValues>({})
  const [facetValues, setFacetValues] = useState<FacetValueRef[]>([])
  const filters = useFacetValueOptions()
  const [errors, setErrors] = useState<FieldErrors>({})
  const draft = useDraftVariants()
  const media = useDraftMedia()
  const categories = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: canWrite,
  })

  const create = useMutation({
    mutationFn: (input: CreateInput) => rpc.admin.products.create(input),
    onSuccess: async ({ publicId }) => {
      toast.success(m.product_created())
      // The product exists now: a failure here is shown, and its page offers both fields again.
      const priced = await draft.savePrices(publicId).catch(() => false)
      if (!priced) toast.error(m.the_price_or_stock_was_not_saved_set())
      if (!(await media.save(publicId).catch(() => false))) toast.error(m.media_not_saved())
      void navigate({ to: "/products/$productId", params: { productId: publicId } })
    },
    onError: (error) => {
      setErrors({ form: toApiError(error).message })
      showProblem()
    },
  })

  function submit() {
    const unfinished = optionsProblem(draft.options)
    const variants = draft.build()
    const input = toCreateInput(values, variants ?? { variants: [] }, customFields, facetValues)
    const found = validate(input, "create")
    // what is wrong with a variant is said where it stands
    if (!variants) delete found.form
    if (unfinished) found.form = unfinished
    setErrors(found)
    if (variants && Object.keys(found).length === 0) create.mutate(input)
    else showProblem()
  }

  return (
    <ProductForm
      mode="create"
      values={values}
      errors={errors}
      canSave={canWrite}
      pending={create.isPending}
      onChange={setValues}
      onSubmit={submit}
      heading={m.new_product()}
      media={
        canWrite ? (
          <ProductMedia
            items={media.items}
            busy={create.isPending}
            onItemsChange={media.setItems}
            onFiles={can("media:write") ? media.addFiles : undefined}
            onPick={media.pick}
          />
        ) : null
      }
      mainExtra={
        <>
          {canWrite ? (
            <NewVariantsCard
              draft={draft}
              product={values}
              taxCategories={
                categories.data?.items ?? [{ code: "standard", name: m.tax_category() }]
              }
            />
          ) : null}
          <CustomFieldsCard
            entity="product"
            product={values}
            value={customFields}
            onChange={setCustomFields}
          />
          <Container>
            <FacetValuesField
              groups={filters.groups}
              value={facetValues}
              disabled={!canWrite}
              onChange={setFacetValues}
            />
          </Container>
        </>
      }
    />
  )
}
