import { Alert, Label, QuickField } from "@openmers/ui"
import { toApiError } from "../../../lib/apiError"
import { m } from "../../../paraglide/messages.js"
import { currencySymbol } from "../../prices/money"
import { PriceSource } from "../PriceSource"
import type { ProductDetail } from "../productFormState"
import { beforeColumn } from "../typedCells"
import type { useVariantCells } from "../useVariantCells"
import { PriceInput } from "../VariantCells"

/** Price of one variant in every currency, with the price before a discount beside it. */
export function VariantPrice({
  variant,
  cells,
}: {
  variant: ProductDetail["variants"][number]
  cells: ReturnType<typeof useVariantCells>
}) {
  const id = variant.publicId
  const locked = !cells.canPrice || !cells.loaded
  const problem = cells.error ? toApiError(cells.error).message : cells.problem
  return (
    <>
      {problem ? (
        <Alert variant="error" data-error="">
          {problem}
        </Alert>
      ) : null}
      {cells.lists.map((list) => {
        const { currency } = list
        const before = cells.before(id, list)
        const label = m.price_before_discount_in({ currency })
        return (
          <div key={list.publicId} className="flex flex-wrap items-start gap-2">
            <div className="w-44">
              <PriceInput
                label={m.price_of_in({ sku: variant.sku, currency })}
                list={list}
                disabled={locked}
                value={cells.price(id, list)}
                placeholder={cells.ratePrice(id, list)}
                onChange={(value) => cells.type([id], list.publicId, value)}
              />
              <PriceSource cells={cells} variantId={id} sku={variant.sku} list={list} />
            </div>
            <QuickField
              label={m.before_discount()}
              value={before ? `${currencySymbol(currency)}${before}` : ""}
              disabled={locked}
            >
              <Label>{label}</Label>
              <PriceInput
                label={label}
                list={list}
                disabled={locked}
                value={before}
                onChange={(value) => cells.type([id], beforeColumn(list.publicId), value)}
              />
            </QuickField>
          </div>
        )
      })}
    </>
  )
}
