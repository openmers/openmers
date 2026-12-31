import { Alert, Button, Container, Heading, Label, SkeletonCard } from "@openmers/ui"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { PriceSource } from "./PriceSource"
import type { ProductDetail } from "./productFormState"
import { beforeColumn, useVariantCells } from "./useVariantCells"
import { PriceInput, StockInput } from "./VariantCells"

/** Price, price before a discount and stock in every warehouse of one variant. */
export function VariantPriceCard({ variant }: { variant: ProductDetail["variants"][number] }) {
  const cells = useVariantCells([variant])
  const { lists, locations, save, canPrice, canStock } = cells
  if (cells.isLoading) return <SkeletonCard className="h-40" />
  if (lists.length === 0 && locations.length === 0 && !cells.error) return null
  const id = variant.publicId
  const locked = !canPrice || !cells.loaded

  return (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.price_and_stock()}</Heading>
      {cells.error || cells.problem ? (
        <Alert variant="error">
          {cells.error ? toApiError(cells.error).message : cells.problem}
        </Alert>
      ) : null}
      {lists.map((list) => (
        <div key={list.publicId} className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <Label>{m.price_2({ currency: list.currency })}</Label>
            <PriceInput
              label={m.price_in({ currency: list.currency })}
              list={list}
              disabled={locked}
              value={cells.price(id, list)}
              placeholder={cells.ratePrice(id, list)}
              onChange={(value) => cells.type([id], list.publicId, value)}
            />
            <PriceSource cells={cells} variantId={id} sku={variant.sku} list={list} />
          </div>
          <div className="flex flex-col gap-1">
            <Label>{m.price_before_discount({ currency: list.currency })}</Label>
            <PriceInput
              label={m.price_before_discount_in({ currency: list.currency })}
              list={list}
              disabled={locked}
              value={cells.before(id, list)}
              onChange={(value) => cells.type([id], beforeColumn(list.publicId), value)}
            />
          </div>
        </div>
      ))}
      {locations.map((location) => (
        <div key={location.publicId} className="flex flex-col gap-1">
          <Label>{m.in_stock_at({ name: location.name })}</Label>
          <StockInput cells={cells} variant={variant} location={location} />
        </div>
      ))}
      {canPrice || canStock ? (
        <Button
          type="button"
          className="self-end"
          isLoading={save.isPending}
          disabled={!cells.dirty || !cells.loaded}
          onClick={() => save.mutate()}
        >
          {m.save_price_and_stock()}
        </Button>
      ) : null}
    </Container>
  )
}
