import { Alert, Container, Heading, SkeletonCard, toast } from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { type ReactNode, useState } from "react"
import { rpc } from "../../lib/api"
import { isStaleWrite, toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { useActiveChannel } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { CustomFieldsCard } from "../customFields/CustomFieldsEditor"
import type { FieldValues } from "../customFields/fieldTypes"
import type { FacetValueRef } from "../facets/facetsForm"
import { usePageTitle } from "../shell/usePageTitle"
import { ConflictPanel } from "./ConflictPanel"
import { DigitalFiles } from "./DigitalFiles"
import { DuplicateProductButton } from "./DuplicateProductButton"
import { FacetValuesField } from "./FacetValuesField"
import { useFacetValueOptions } from "./facetValueOptions"
import { PersonalizationFields } from "./PersonalizationFields"
import { ProductForm } from "./ProductForm"
import { ProductImages } from "./ProductImages"
import { ProductRelated } from "./ProductRelated"
import {
  type PersonalizationValues,
  personalizationError,
  toPersonalizationValues,
} from "./personalizationForm"
import {
  type FieldErrors,
  type ProductDetail,
  toUpdateInput,
  toValues,
  type UpdateInput,
  validate,
} from "./productFormState"
import { VariantsTable } from "./VariantsTable"

export function ProductEdit({ id }: { id: string }) {
  const query = useQuery(rpc.admin.products.get.queryOptions({ input: { publicId: id } }))
  const languages = useShopLanguages()
  usePageTitle(mainTranslation(query.data?.translations ?? [], languages)?.name ?? null)
  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <SkeletonCard className="h-48" />
  return (
    /* Keyed so opening a copy (same route, new id) resets the form state. */
    <EditForm key={query.data.publicId} product={query.data}>
      <ProductImages productId={query.data.publicId} options={query.data.options} />
      {/* Variant writes invalidate this query; the keyed form keeps its own state so edits survive. */}
      <VariantsTable product={query.data} />
      {query.data.variants
        .filter((v) => v.fulfillmentType === "digital" && !v.giftCard)
        .map((v) => (
          <DigitalFiles key={v.publicId} variantId={v.publicId} sku={v.sku} />
        ))}
    </EditForm>
  )
}

const formFields = (item: ProductDetail) =>
  JSON.stringify([toValues(item), item.facetValues, item.personalization, item.customFields])

/** The page is long: the button may be far from what has to be corrected. */
const showProblem = () =>
  requestAnimationFrame(() =>
    document
      .querySelector('[aria-invalid="true"], [data-error]')
      ?.scrollIntoView?.({ block: "center" }),
  )

/** Edits against `base` (its `version` is sent); a 409 loads the server copy for comparison. */
function EditForm({ product, children }: { product: ProductDetail; children?: ReactNode }) {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canSave = can("products:write")
  const options = useFacetValueOptions()
  const channel = useActiveChannel()
  const [base, setBase] = useState(product)
  const languages = useShopLanguages()
  const [values, setValues] = useState(() => toValues(product, languages))
  const [facetValues, setFacetValues] = useState<FacetValueRef[]>(() => [...product.facetValues])
  const [personalization, setPersonalization] = useState<PersonalizationValues>(() =>
    toPersonalizationValues(product.personalization, product.translations[0]?.lang ?? "en"),
  )
  const [customFields, setCustomFields] = useState<FieldValues>(() => product.customFields ?? {})
  const [errors, setErrors] = useState<FieldErrors>({})
  const [conflict, setConflict] = useState<ProductDetail | null>(null)

  // An options change on this page raises the version without touching this form's fields.
  if (product.version > base.version && formFields(product) === formFields(base)) setBase(product)

  const save = useMutation({
    mutationFn: (input: UpdateInput) => rpc.admin.products.update(input),
    onSuccess: async () => {
      // Reload so the form shows the stored slug (server may normalize or generate it).
      const fresh = await rpc.admin.products.get({ publicId: product.publicId })
      setBase(fresh)
      setValues(toValues(fresh, languages))
      setFacetValues([...fresh.facetValues])
      setPersonalization(
        toPersonalizationValues(fresh.personalization, fresh.translations[0]?.lang ?? "en"),
      )
      setCustomFields(fresh.customFields ?? {})
      setConflict(null)
      toast.success(m.product_saved())
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: product.publicId } }),
      })
    },
    onError: async (error) => {
      if (!isStaleWrite(error)) {
        setErrors({ form: toApiError(error).message })
        return showProblem()
      }
      setConflict(await rpc.admin.products.get({ publicId: product.publicId }))
      showProblem()
    },
  })

  function submit(against: ProductDetail) {
    const input = toUpdateInput(against, values, facetValues, personalization, customFields)
    const found = validate(input, "edit", personalizationError(personalization))
    setErrors(found)
    if (Object.keys(found).length === 0) return save.mutate(input)
    showProblem()
  }

  return (
    <ProductForm
      mode="edit"
      values={values}
      errors={errors}
      canSave={canSave}
      pending={save.isPending}
      onChange={setValues}
      onSubmit={() => submit(base)}
      header={
        <>
          <Container className="flex items-center justify-between gap-4">
            <Heading level="h1">
              {mainTranslation(product.translations, languages)?.name ?? product.publicId}
            </Heading>
            {canSave ? <DuplicateProductButton publicId={product.publicId} /> : null}
          </Container>
          {conflict ? (
            <Container data-error="">
              <ConflictPanel
                mine={values}
                server={toValues(conflict, languages)}
                pending={save.isPending}
                onReload={() => {
                  setBase(conflict)
                  setValues(toValues(conflict, languages))
                  setFacetValues([...conflict.facetValues])
                  setPersonalization(
                    toPersonalizationValues(
                      conflict.personalization,
                      conflict.translations[0]?.lang ?? "en",
                    ),
                  )
                  setCustomFields(conflict.customFields ?? {})
                  setConflict(null)
                }}
                onOverwrite={() => {
                  setBase(conflict)
                  submit(conflict)
                }}
              />
            </Container>
          ) : null}
        </>
      }
      mainExtra={
        <>
          {children}
          <CustomFieldsCard
            entity="product"
            value={customFields}
            disabled={!canSave}
            onChange={setCustomFields}
          />
          <Container>
            <PersonalizationFields
              value={personalization}
              currencies={channel?.currencies}
              disabled={!canSave}
              error={errors.personalization}
              onChange={setPersonalization}
            />
          </Container>
          <Container>
            <FacetValuesField
              groups={options.groups}
              value={facetValues}
              disabled={!canSave}
              onChange={setFacetValues}
            />
          </Container>
          <ProductRelated productId={product.publicId} canWrite={canSave} />
        </>
      }
    />
  )
}
