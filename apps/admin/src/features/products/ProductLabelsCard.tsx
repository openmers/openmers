import { Badge, Button, Container, Heading, Hint, Input, Label } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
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
  const [tag, setTag] = useState("")
  const used = useQuery(rpc.admin.products.labels.queryOptions()).data

  function addTag() {
    const next = tag.split(",").flatMap((item) => item.trim() || [])
    onChange({ ...values, tags: [...new Set([...values.tags, ...next])] })
    setTag("")
  }

  const offers = (id: string, items: string[] = []) => (
    <datalist id={id}>
      {items.map((item) => (
        <option key={item} value={item} />
      ))}
    </datalist>
  )

  return (
    <Container>
      <fieldset className="flex flex-col gap-3" disabled={disabled}>
        <Heading level="h2">{m.organization()}</Heading>
        <div className="flex flex-col gap-1">
          <Label htmlFor="product-vendor">{m.brand()}</Label>
          <Input
            id="product-vendor"
            list="used-vendors"
            maxLength={200}
            value={values.vendor}
            onChange={(event) => onChange({ ...values, vendor: event.target.value })}
          />
          {offers("used-vendors", used?.vendors)}
          <Hint>{m.shown_on_the_product_page()}</Hint>
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="product-type">{m.product_type()}</Label>
          <Input
            id="product-type"
            list="used-types"
            maxLength={200}
            value={values.productType}
            onChange={(event) => onChange({ ...values, productType: event.target.value })}
          />
          {offers("used-types", used?.types)}
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor="product-google-category">{m.google_product_category()}</Label>
          <Input
            id="product-google-category"
            maxLength={200}
            placeholder={m.apparel_accessories_clothing()}
            value={values.googleCategory}
            onChange={(event) => onChange({ ...values, googleCategory: event.target.value })}
          />
          <Hint>{m.sent_to_shopping_sites_with_the_product_feed()}</Hint>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="product-tag">{m.tags()}</Label>
          <div className="flex gap-2">
            <Input
              id="product-tag"
              list="used-tags"
              maxLength={100}
              value={tag}
              onChange={(event) => setTag(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return
                event.preventDefault()
                addTag()
              }}
            />
            {offers("used-tags", used?.tags)}
            <Button type="button" variant="secondary" disabled={!tag.trim()} onClick={addTag}>
              {m.add_2()}
            </Button>
          </div>
          {values.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {values.tags.map((item) => (
                <li key={item} className="flex items-center gap-1">
                  <Badge>{item}</Badge>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    aria-label={m.remove_tag_3({ item })}
                    onClick={() =>
                      onChange({ ...values, tags: values.tags.filter((other) => other !== item) })
                    }
                  >
                    ×
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </fieldset>
    </Container>
  )
}
