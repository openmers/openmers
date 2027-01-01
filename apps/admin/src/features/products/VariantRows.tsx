import { Button, Checkbox, TableCell, TableRow, Text } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { PriceSource } from "./PriceSource"
import { type ProductDetail, variantLabel } from "./productFormState"
import type { useVariantCells } from "./useVariantCells"
import { PriceInput, StockInput } from "./VariantCells"
import type { VariantGroup } from "./variantGroups"

type Cells = ReturnType<typeof useVariantCells>

/** "10.00 – 12.50", or the one price they share. */
function range(prices: string[]): string {
  const known = prices.filter(Boolean).sort((a, b) => Number(a) - Number(b))
  const [low, high] = [known[0], known.at(-1)]
  return low === high ? (low ?? "") : `${low} – ${high}`
}

/** A group with its shared price, then its variants while it is open. */
export function VariantRows({
  group,
  rows,
  options,
  cells,
  open,
  onToggle,
  selected,
  onSelect,
  onPick,
}: {
  group: VariantGroup
  /** Those of them that are drawn. */
  rows: VariantGroup["variants"]
  options: ProductDetail["options"]
  cells: Cells
  open: boolean
  onToggle: () => void
  /** Missing when nothing can be done with a selection. */
  selected?: ReadonlySet<string>
  onSelect: (ids: string[], on: boolean) => void
  /** Opens one variant with everything about it. */
  onPick: (variantId: string) => void
}) {
  const ids = group.variants.map((variant) => variant.publicId)
  const locked = !cells.canPrice || !cells.loaded
  const header = group.label ? (
    <TableRow>
      {selected ? (
        <TableCell>
          <Checkbox
            aria-label={m.select_3({ label: group.label })}
            checked={ids.every((id) => selected.has(id))}
            onCheckedChange={(on) => onSelect(ids, on)}
          />
        </TableCell>
      ) : null}
      <TableCell>
        <Button
          type="button"
          size="small"
          variant="transparent"
          aria-expanded={open}
          onClick={onToggle}
        >
          {group.label}
          <Text size="xsmall" className="text-muted-foreground">
            {m.variants_2({ count: ids.length })}
          </Text>
        </Button>
      </TableCell>
      {cells.lists.map((list) => {
        const prices = ids.map((id) => cells.price(id, list))
        const same = new Set(prices).size === 1
        return (
          <TableCell key={list.publicId} className="min-w-36 align-top">
            <PriceInput
              label={m.price_of_all_in({ label: group.label, currency: list.currency })}
              list={list}
              disabled={locked}
              value={same ? (prices[0] ?? "") : ""}
              placeholder={range(prices)}
              onChange={(value) => cells.type(ids, list.publicId, value)}
            />
          </TableCell>
        )
      })}
      {cells.locations.map((location) => (
        <TableCell key={location.publicId} className="min-w-28 align-top">
          <Text size="small" className="text-muted-foreground">
            {/* the stock of a closed group is not read */}
            {open
              ? m.in_total({
                  reduce: group.variants.reduce(
                    (sum, { publicId, trackInventory }) =>
                      trackInventory
                        ? sum + (Number(cells.stock(publicId, location.publicId)) || 0)
                        : sum,
                    0,
                  ),
                })
              : null}
          </Text>
        </TableCell>
      ))}
    </TableRow>
  ) : null

  return (
    <>
      {header}
      {open || !group.label
        ? rows.map((variant) => (
            <TableRow key={variant.publicId}>
              {selected ? (
                <TableCell>
                  <Checkbox
                    aria-label={m.select_4({ sku: variant.sku })}
                    checked={selected.has(variant.publicId)}
                    onCheckedChange={(on) => onSelect([variant.publicId], on)}
                  />
                </TableCell>
              ) : null}
              <TableCell>
                <button
                  type="button"
                  className="cursor-pointer text-start text-link outline-ring hover:underline focus-visible:outline-2"
                  onClick={() => onPick(variant.publicId)}
                >
                  {variantLabel(variant, options) || variant.sku}
                </button>
                {variant.optionValues.length > 0 ? (
                  <Text size="xsmall" className="text-muted-foreground">
                    {variant.sku}
                  </Text>
                ) : null}
                {variant.components?.length ? (
                  <Text size="small" className="text-muted-foreground">
                    {m.set({
                      components: variant.components
                        .map((c) => `${c.quantity} × ${c.sku}`)
                        .join(", "),
                    })}
                  </Text>
                ) : null}
              </TableCell>
              {cells.lists.map((list) => (
                <TableCell key={list.publicId} className="min-w-36 align-top">
                  <PriceInput
                    label={m.price_of_in({ sku: variant.sku, currency: list.currency })}
                    list={list}
                    disabled={locked}
                    value={cells.price(variant.publicId, list)}
                    placeholder={cells.ratePrice(variant.publicId, list)}
                    onChange={(value) => cells.type([variant.publicId], list.publicId, value)}
                  />
                  <PriceSource
                    cells={cells}
                    variantId={variant.publicId}
                    sku={variant.sku}
                    list={list}
                  />
                </TableCell>
              ))}
              {cells.locations.map((location) => (
                <TableCell key={location.publicId} className="min-w-28 align-top">
                  <StockInput cells={cells} variant={variant} location={location} />
                </TableCell>
              ))}
            </TableRow>
          ))
        : null}
    </>
  )
}
