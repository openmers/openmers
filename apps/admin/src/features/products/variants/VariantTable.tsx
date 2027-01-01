import { Table, TableBody, TableHeader, TableHeaderCell, TableRow } from "@openmers/ui"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import type { useVariantCells } from "../useVariantCells"
import { VariantRows } from "../VariantRows"
import type { VariantGroup } from "../variantGroups"

/** All variants with their prices and stock, typed in place. */
export function VariantTable({
  groups,
  rowsOf,
  options,
  cells,
  isOpen,
  onToggle,
  selected,
  onSelect,
  onPick,
}: {
  groups: VariantGroup[]
  /** The variants drawn in each of the groups, in the same order. */
  rowsOf: VariantGroup["variants"][]
  options: ProductDetail["options"]
  cells: ReturnType<typeof useVariantCells>
  isOpen: (key: string) => boolean
  onToggle: (key: string) => void
  /** Missing when nothing can be done with a selection. */
  selected?: ReadonlySet<string>
  onSelect: (ids: string[], on: boolean) => void
  onPick: (variantId: string) => void
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          {selected ? <TableHeaderCell /> : null}
          <TableHeaderCell>{m.variant()}</TableHeaderCell>
          {cells.lists.map((list) => (
            <TableHeaderCell key={list.publicId}>
              {m.price_2({ currency: list.currency })}
            </TableHeaderCell>
          ))}
          {cells.locations.map((location) => (
            <TableHeaderCell key={location.publicId}>
              {m.in_stock_2({
                detail: cells.locations.length > 1 ? ` (${location.name})` : "",
              })}
            </TableHeaderCell>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((item, at) => (
          <VariantRows
            key={item.key}
            group={item}
            rows={rowsOf[at] ?? []}
            options={options}
            cells={cells}
            open={isOpen(item.key)}
            onToggle={() => onToggle(item.key)}
            selected={selected}
            onSelect={onSelect}
            onPick={onPick}
          />
        ))}
      </TableBody>
    </Table>
  )
}
