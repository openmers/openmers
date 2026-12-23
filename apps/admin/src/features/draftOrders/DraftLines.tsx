import {
  Button,
  Checkbox,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from "@openmers/ui"
import { VariantSearchPicker } from "../prices/VariantSearchPicker"
import type { Line } from "./draftOrderForm"

/** Items of a draft: variants of the catalog and free ones, with their agreed prices. */
export function DraftLines({
  lines,
  currency,
  onChange,
}: {
  lines: Line[]
  currency: string
  onChange: (lines: Line[]) => void
}) {
  const set = (key: string, patch: Partial<Line>) =>
    onChange(lines.map((line) => (line.key === key ? { ...line, ...patch } : line)))

  return (
    <div className="flex flex-col gap-3">
      <VariantSearchPicker
        selected={[]}
        onSelect={({ publicId, name, sku }) => {
          if (lines.some((line) => line.key === publicId)) return
          onChange([
            ...lines,
            {
              key: publicId,
              variant: publicId,
              name,
              sku,
              physical: true,
              quantity: "1",
              price: "",
            },
          ])
        }}
      />
      <div>
        <Button
          type="button"
          size="small"
          variant="secondary"
          onClick={() =>
            onChange([
              ...lines,
              {
                key: crypto.randomUUID(),
                variant: null,
                name: "",
                sku: null,
                physical: true,
                quantity: "1",
                price: "",
              },
            ])
          }
        >
          Add an item not in the catalog
        </Button>
      </div>
      {lines.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>Item</TableHeaderCell>
              <TableHeaderCell>Quantity</TableHeaderCell>
              <TableHeaderCell>Price ({currency})</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line, index) => {
              const label = line.sku ?? (line.name || `item ${index + 1}`)
              return (
                <TableRow key={line.key}>
                  <TableCell>
                    {line.variant ? (
                      `${line.name} · ${line.sku}`
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          size="small"
                          className="w-48"
                          maxLength={200}
                          placeholder="Name"
                          aria-label={`Name of item ${index + 1}`}
                          value={line.name}
                          onChange={(event) => set(line.key, { name: event.target.value })}
                        />
                        <Checkbox
                          id={`physical-${line.key}`}
                          checked={line.physical}
                          onCheckedChange={(checked) =>
                            set(line.key, { physical: checked === true })
                          }
                        />
                        <Label htmlFor={`physical-${line.key}`}>Needs delivery</Label>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Input
                      size="small"
                      className="w-20"
                      inputMode="numeric"
                      aria-label={`Quantity of ${label}`}
                      value={line.quantity}
                      onChange={(event) => set(line.key, { quantity: event.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      size="small"
                      className="w-28"
                      inputMode="decimal"
                      placeholder={line.variant ? "Shop price" : "0.00"}
                      aria-label={`Price of ${label}`}
                      value={line.price}
                      onChange={(event) => set(line.key, { price: event.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      size="small"
                      variant="transparent"
                      aria-label={`Remove ${label}`}
                      onClick={() => onChange(lines.filter((item) => item.key !== line.key))}
                    >
                      Remove
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : null}
    </div>
  )
}
