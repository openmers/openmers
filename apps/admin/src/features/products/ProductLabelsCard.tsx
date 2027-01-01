import { Container } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { TextProperty } from "../../components/PropertyFields"
import { TagsProperty } from "../../components/TagsProperty"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import type { ProductFormValues } from "./productFormState"

/** Brand, product type and tags; what other products use is offered while typing. */
export function ProductLabelsCard({
  values,
  disabled,
  onChange,
}: {
  values: ProductFormValues
  disabled: boolean
  onChange: (values: ProductFormValues) => void
}) {
  const used = useQuery(rpc.admin.products.labels.queryOptions()).data
  return (
    <>
      <Container className="flex flex-col gap-0.5">
        <TextProperty
          id="product-google-category"
          label={m.google_product_category()}
          value={values.googleCategory}
          offers={used?.categories}
          placeholder={m.apparel_accessories_clothing()}
          hint={m.sent_to_shopping_sites_with_the_product_feed()}
          disabled={disabled}
          onChange={(googleCategory) => onChange({ ...values, googleCategory })}
        />
        <TextProperty
          id="product-type"
          label={m.product_type()}
          value={values.productType}
          offers={used?.types}
          disabled={disabled}
          onChange={(productType) => onChange({ ...values, productType })}
        />
        <TextProperty
          id="product-vendor"
          label={m.brand()}
          value={values.vendor}
          offers={used?.vendors}
          hint={m.shown_on_the_product_page()}
          disabled={disabled}
          onChange={(vendor) => onChange({ ...values, vendor })}
        />
      </Container>
      <TagsProperty
        id="product-tag"
        value={values.tags}
        offers={used?.tags}
        readOnly={disabled}
        onAdd={(tags) => onChange({ ...values, tags: [...new Set([...values.tags, ...tags])] })}
        onRemove={(tag) => onChange({ ...values, tags: values.tags.filter((t) => t !== tag) })}
      />
    </>
  )
}
