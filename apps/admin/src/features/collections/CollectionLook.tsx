import {
  Container,
  Heading,
  Hint,
  PropertyRow,
  QuietSelectTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import type { CollectionFormValues } from "./collectionsForm"

const SORTS: [CollectionFormValues["defaultSort"], string][] = [
  ["default", m.by_hand()],
  ["sales", m.best_selling()],
  ["newest", m.newest()],
  ["price", m.price_low_to_high()],
  ["price_desc", m.price_high_to_low()],
  ["name", m.name()],
]

/** Product order of the collection's storefront page. */
export function CollectionLook({
  values,
  canSave,
  onChange,
}: {
  values: CollectionFormValues
  canSave: boolean
  onChange: (values: CollectionFormValues) => void
}) {
  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.storefront_page()}</Heading>
      <fieldset className="flex flex-col gap-3" disabled={!canSave}>
        <PropertyRow label={m.product_order()} htmlFor="collectionSort">
          <Select
            value={values.defaultSort}
            onValueChange={(next) => {
              const sort = SORTS.find(([value]) => value === next)
              if (sort) onChange({ ...values, defaultSort: sort[0] })
            }}
          >
            <QuietSelectTrigger id="collectionSort">
              <SelectValue />
            </QuietSelectTrigger>
            <SelectContent align="end">
              {SORTS.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PropertyRow>
        <Hint>{m.visitors_can_still_choose_another_order()}</Hint>
      </fieldset>
    </Container>
  )
}
