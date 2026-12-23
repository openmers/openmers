import {
  Alert,
  Button,
  FocusModalBody,
  FocusModalClose,
  FocusModalContent,
  FocusModalFooter,
  FocusModalHeader,
  FocusModalTitle,
  toast,
} from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { CustomFieldsEditor } from "../customFields/CustomFieldsEditor"
import type { FieldValues } from "../customFields/fieldTypes"
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "./FacetValuesField"
import { useFacetValueOptions } from "./facetValueOptions"
import { VariantFields } from "./VariantFields"
import {
  buildVariantCreate,
  buildVariantUpdate,
  type TaxCategory,
  toVariantValues,
  type VariantCreatePayload,
  type VariantDetail,
  type VariantErrors,
  type VariantFormValues,
  type VariantOption,
  type VariantPatch,
  variantErrorMessage,
} from "./variantFormState"

type SaveInput =
  | { kind: "create"; variant: VariantCreatePayload }
  | { kind: "update"; patch: VariantPatch }

/** Create/edit form; writes only through the variant endpoints and reloads the product read model. */
export function VariantForm({
  productId,
  options,
  taxCategories,
  variant,
  onDone,
}: {
  productId: string
  options: VariantOption[]
  taxCategories: TaxCategory[]
  variant?: VariantDetail
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const facets = useFacetValueOptions()
  const [values, setValues] = useState<VariantFormValues>(() =>
    toVariantValues(variant, taxCategories[0]?.code ?? ""),
  )
  const [facetValues, setFacetValues] = useState<FacetValueRef[]>(() => variant?.facetValues ?? [])
  const [customFields, setCustomFields] = useState<FieldValues>(() => variant?.customFields ?? {})
  const [errors, setErrors] = useState<VariantErrors>({})

  const save = useMutation({
    mutationFn: (input: SaveInput) => {
      if (input.kind === "create")
        return rpc.admin.products.variants.create({
          productPublicId: productId,
          variant: input.variant,
        })
      if (!variant) throw new Error("Variant update without a variant")
      return rpc.admin.products.variants.update({
        publicId: variant.publicId,
        productPublicId: productId,
        version: variant.version,
        patch: input.patch,
      })
    },
    onSuccess: () => {
      toast.success(variant ? "Variant saved" : "Variant added")
      onDone()
      // Reload the product read model (variants + versions); the form above keeps its own state.
      void queryClient.invalidateQueries({
        queryKey: rpc.admin.products.get.key({ input: { publicId: productId } }),
      })
    },
    onError: (error) => setErrors({ form: variantErrorMessage(error) }),
  })

  const change = (patch: Partial<VariantFormValues>) => setValues({ ...values, ...patch })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (variant) {
      const built = buildVariantUpdate(values, facetValues, options, customFields)
      setErrors(built.errors)
      if (Object.keys(built.errors).length === 0)
        save.mutate({ kind: "update", patch: built.patch })
      return
    }
    const built = buildVariantCreate(values, facetValues, options, customFields)
    setErrors(built.errors)
    if (Object.keys(built.errors).length === 0)
      save.mutate({ kind: "create", variant: built.variant })
  }

  return (
    <FocusModalContent>
      <form onSubmit={submit}>
        <FocusModalHeader>
          <FocusModalTitle>
            {variant ? `Edit variant: ${variant.sku}` : "Add variant"}
          </FocusModalTitle>
        </FocusModalHeader>
        <FocusModalBody className="flex flex-col gap-3">
          {errors.form ? <Alert variant="error">{errors.form}</Alert> : null}
          <VariantFields
            values={values}
            errors={errors}
            change={change}
            options={options}
            taxCategories={taxCategories}
          />
          <FacetValuesField
            groups={facets.groups}
            value={facetValues}
            disabled={false}
            onChange={setFacetValues}
          />
          <CustomFieldsEditor entity="variant" value={customFields} onChange={setCustomFields} />
        </FocusModalBody>
        <FocusModalFooter>
          <FocusModalClose asChild>
            <Button type="button" variant="secondary" disabled={save.isPending}>
              Cancel
            </Button>
          </FocusModalClose>
          <Button type="submit" isLoading={save.isPending}>
            {variant ? "Save" : "Add"}
          </Button>
        </FocusModalFooter>
      </form>
    </FocusModalContent>
  )
}
