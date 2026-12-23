import {
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { VariantSearchPicker } from "../prices/VariantSearchPicker"
import type { Line } from "./stockOrderForm"

/** The variants of a draft, their quantities and, on a purchase order, what one costs. */
export function StockOrderLines({
  lines,
  currency,
  onChange,
}: {
  lines: Line[]
  /** Set on a purchase order; adds the cost column. */
  currency: string | null
  onChange: (lines: Line[]) => void
}) {
  const set = (id: string, patch: Partial<Line>) =>
    onChange(lines.map((line) => (line.variantPublicId === id ? { ...line, ...patch } : line)))

  return (
    <div className="flex flex-col gap-3">
      <VariantSearchPicker
        selected={[]}
        onSelect={({ publicId, name, sku }) => {
          if (lines.some((line) => line.variantPublicId === publicId)) return
          onChange([...lines, { variantPublicId: publicId, name, sku, quantity: "1", cost: "" }])
        }}
      />
      {lines.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Product</TableHeaderCell>
              <TableHeaderCell>SKU</TableHeaderCell>
              <TableHeaderCell>Quantity</TableHeaderCell>
              {currency ? <TableHeaderCell>Unit cost ({currency})</TableHeaderCell> : null}
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.variantPublicId}>
                <TableCell>{line.name}</TableCell>
                <TableCell>{line.sku}</TableCell>
                <TableCell>
                  <Input
                    size="small"
                    className="w-24"
                    inputMode="numeric"
                    aria-label={`Quantity of ${line.sku}`}
                    value={line.quantity}
                    onChange={(event) =>
                      set(line.variantPublicId, { quantity: event.target.value })
                    }
                  />
                </TableCell>
                {currency ? (
                  <TableCell>
                    <Input
                      size="small"
                      className="w-28"
                      inputMode="decimal"
                      aria-label={`Unit cost of ${line.sku}`}
                      value={line.cost}
                      onChange={(event) => set(line.variantPublicId, { cost: event.target.value })}
                    />
                  </TableCell>
                ) : null}
                <TableCell>
                  <Button
                    type="button"
                    size="small"
                    variant="transparent"
                    aria-label={`Remove ${line.sku}`}
                    onClick={() =>
                      onChange(
                        lines.filter((item) => item.variantPublicId !== line.variantPublicId),
                      )
                    }
                  >
                    Remove
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </div>
  )
}
