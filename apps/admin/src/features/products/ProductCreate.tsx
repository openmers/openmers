import { Container, Heading, toast } from "@openmers/ui"
import { useMutation, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { toMinorUnits } from "../prices/money"
import { ProductForm } from "./ProductForm"
import { parseCount, saveFirstPriceAndStock, usePriceStockColumns } from "./priceStock"
import {
  type CreateInput,
  channelLanguages,
  emptyProduct,
  type FieldErrors,
  toCreateInput,
  validate,
} from "./productFormState"

/** New product: one translation and one variant, with its first price and stock. */
export function ProductCreate() {
  const navigate = useNavigate()
  const { can } = usePermissions()
  const [values, setValues] = useState(() => emptyProduct(["en"]))
  const [errors, setErrors] = useState<FieldErrors>({})
  const categories = useQuery(rpc.admin.tax.categories.list.queryOptions({ input: {} }))
  const { lists, locations, canPrice, canStock } = usePriceStockColumns()
  const canReadChannels = can("channels:read")
  const channels = useQuery({
    ...rpc.admin.channels.list.queryOptions(),
    enabled: canReadChannels,
  })

  useEffect(() => {
    if (!channels.data) return
    const languages = channelLanguages(channels.data)
    setValues((current) => {
      const missing = languages.filter(
        (lang) => !current.translations.some((item) => item.lang === lang),
      )
      if (missing.length === 0) return current
      return {
        ...current,
        translations: [
          ...current.translations,
          ...missing.map((lang) => ({
            lang,
            name: "",
            slug: "",
            description: "",
            seoTitle: "",
            seoDescription: "",
          })),
        ],
      }
    })
  }, [channels.data])

  const list = canPrice ? lists[0] : undefined
  const location = canStock ? locations[0] : undefined
  const create = useMutation({
    mutationFn: (input: CreateInput) => rpc.admin.products.create(input),
    onSuccess: async (result) => {
      toast.success("Product created")
      // The product exists now: a failure here is shown, and its page offers both fields again.
      await saveFirstPriceAndStock(result.publicId, {
        price: values.price,
        quantity: values.quantity,
        list,
        location,
      }).catch(() => toast.error("The price or stock was not saved. Set it on this page."))
      void navigate({ to: "/products/$productId", params: { productId: result.publicId } })
    },
    onError: (error) => setErrors({ form: toApiError(error).message }),
  })

  function submit() {
    const input = toCreateInput(values)
    const found = validate(input, "create")
    if (list && values.price.trim() !== "" && toMinorUnits(values.price, list.currency) === null) {
      found.price = "Enter a valid price."
    }
    if (values.quantity.trim() !== "" && parseCount(values.quantity) === null) {
      found.quantity = "Enter a whole number, zero or more."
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
          <Heading level="h1">New product</Heading>
        </Container>
      }
    />
  )
}
