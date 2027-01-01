import { Container, Heading, toast } from "@openmers/ui"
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
import { toMinorUnits } from "../prices/money"
import { ProductForm } from "./ProductForm"
import { parseCount, saveFirstPriceAndStock, usePriceStockColumns } from "./priceStock"
import {
  type CreateInput,
  emptyProduct,
  type FieldErrors,
  toCreateInput,
  validate,
} from "./productFormState"
import { optionsProblem } from "./productOptionsForm"

/** New product: its options, variants, first price and stock. */
export function ProductCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const [values, setValues] = useState(() => emptyProduct(languages))
  const [customFields, setCustomFields] = useState<FieldValues>({})
  const [errors, setErrors] = useState<FieldErrors>({})
  const categories = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
  const { lists, locations, canPrice, canStock } = usePriceStockColumns()

  const list = canPrice ? lists[0] : undefined
  const location = canStock ? locations[0] : undefined
  const create = useMutation({
    mutationFn: (input: CreateInput) => rpc.admin.products.create(input),
    onSuccess: async (result) => {
      toast.success(m.product_created())
      // The product exists now: a failure here is shown, and its page offers both fields again.
      await saveFirstPriceAndStock(result.publicId, {
        price: values.price,
        quantity: values.quantity,
        list,
        location,
      }).catch(() => toast.error(m.the_price_or_stock_was_not_saved_set()))
      void navigate({ to: "/products/$productId", params: { productId: result.publicId } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const input = toCreateInput(values, customFields)
    const found = validate(input, "create")
    if (list && values.price.trim() !== "" && toMinorUnits(values.price, list.currency) === null) {
      found.price = m.enter_a_valid_price()
    }
    if (values.quantity.trim() !== "" && parseCount(values.quantity) === null) {
      found.quantity = m.enter_a_whole_number_zero_or_more()
    }
    const optionProblem = optionsProblem(input.options ?? [])
    if (optionProblem) {
      // The combinations are not sent, so what the schema says about them is noise.
      delete found.form
      found.options = optionProblem
    }
    setErrors(found)
    if (Object.keys(found).length === 0) create.mutate(input)
  }

  return (
    <ProductForm
      mode="create"
      values={values}
      errors={errors}
      canSave={can("products:write")}
      pending={create.isPending}
      onChange={setValues}
      onSubmit={submit}
      taxCategories={categories.data?.items ?? []}
      priceCurrency={list?.currency}
      hasStock={location !== undefined}
      header={
        <Container>
          <Heading level="h1">{m.new_product()}</Heading>
        </Container>
      }
      mainExtra={
        <CustomFieldsCard
          entity="product"
          product={values}
          value={customFields}
          onChange={setCustomFields}
        />
      }
    />
  )
}
