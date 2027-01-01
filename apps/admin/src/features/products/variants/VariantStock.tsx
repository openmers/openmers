import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { m } from "../../../paraglide/messages.js"
import type { ProductDetail } from "../productFormState"
import type { useVariantCells } from "../useVariantCells"
import { StockInput } from "../VariantCells"

/** What lies in each warehouse of one variant, and how much of it is promised. */
export function VariantStock({
  variant,
  cells,
}: {
  variant: ProductDetail["variants"][number]
  cells: ReturnType<typeof useVariantCells>
}) {
  const id = variant.publicId
  const { locations } = cells
  if (locations.length === 0) return null
  if (!variant.trackInventory) {
    return (
      <Text size="small" className="text-muted-foreground">
        {m.stock_after_saving()}
      </Text>
    )
  }
  const rows = locations.map((location) => ({
    location,
    onHand: Number(cells.stock(id, location.publicId)) || 0,
    reserved: cells.reserved(id, location.publicId),
  }))
  const sum = (key: "onHand" | "reserved") => rows.reduce((total, row) => total + row[key], 0)
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHeaderCell>{m.location()}</TableHeaderCell>
          <TableHeaderCell>{m.on_hand()}</TableHeaderCell>
          <TableHeaderCell className="text-end">{m.reserved()}</TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map(({ location, reserved }) => (
          <TableRow key={location.publicId}>
            <TableCell className="whitespace-normal">{location.name}</TableCell>
            <TableCell className="w-32">
              <StockInput cells={cells} variant={variant} location={location} />
            </TableCell>
            <TableCell className="text-end tabular-nums">{reserved}</TableCell>
          </TableRow>
        ))}
        {rows.length > 1 ? (
          <TableRow>
            <TableCell className="font-medium">{m.total()}</TableCell>
            <TableCell className="ps-3 font-medium tabular-nums">{sum("onHand")}</TableCell>
            <TableCell className="text-end tabular-nums">{sum("reserved")}</TableCell>
          </TableRow>
        ) : null}
      </TableBody>
    </Table>
  )
}
