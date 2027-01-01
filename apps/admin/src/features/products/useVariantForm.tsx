import { Alert, toast } from "@openmers/ui"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { type FormEvent, useState } from "react"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { CustomFieldsEditor } from "../customFields/CustomFieldsEditor"
import type { FieldValues } from "../customFields/fieldTypes"
import type { FacetValueRef } from "../facets/facetsForm"
import { FacetValuesField } from "./FacetValuesField"
import { useFacetValueOptions } from "./facetValueOptions"
import { VariantFields } from "./VariantFields"
import {
  buildVariantCreate,
  type TaxCategory,
  toVariantValues,
  type VariantCreatePayload,
  type VariantErrors,
  type VariantFormValues,
  type VariantOption,
  variantErrorMessage,
} from "./variantFormState"

/** State and fields of a new variant. */
export function useVariantForm({
  productId,
  options,
  taxCategories,
  onDone,
}: {
  productId: string
  options: VariantOption[]
  taxCategories: TaxCategory[]
  onDone: () => void
}) {
  const queryClient = useQueryClient()
  const facets = useFacetValueOptions()
  const [values, setValues] = useState<VariantFormValues>(() =>
    toVariantValues(undefined, taxCategories[0]?.code ?? ""),
  )
  const [facetValues, setFacetValues] = useState<FacetValueRef[]>([])
  const [customFields, setCustomFields] = useState<FieldValues>({})
  const [errors, setErrors] = useState<VariantErrors>({})

  const save = useMutation({
    mutationFn: (variant: VariantCreatePayload) =>
      rpc.admin.products.variants.create({ productPublicId: productId, variant }),
    onSuccess: () => {
      toast.success(m.variant_added())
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
    const built = buildVariantCreate(values, facetValues, options, customFields)
    setErrors(built.errors)
    if (Object.keys(built.errors).length === 0) save.mutate(built.variant)
  }

  const fields = (
    <fieldset className="flex flex-col gap-3">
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
      <CustomFieldsEditor
        entity="variant"
        value={customFields}
        disabled={false}
        onChange={setCustomFields}
      />
    </fieldset>
  )
  return { fields, submit, pending: save.isPending }
}
