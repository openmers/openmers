import {
  Alert,
  Container,
  Heading,
  Money,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"

const GROUPS = [
  { by: "product", label: "Product", none: "Deleted product" },
  { by: "collection", label: "Collection", none: "Unnamed" },
  { by: "vendor", label: "Vendor", none: "No vendor" },
  { by: "product_type", label: "Product type", none: "No type" },
  { by: "country", label: "Country", none: "Unknown" },
  { by: "discount", label: "Discount", none: "Unnamed" },
] as const

const countries = new Intl.DisplayNames(["en"], { type: "region" })
const countryName = (code: string) => (/^[A-Z]{2}$/.test(code) ? countries.of(code) : code)

/** Sales and returned pieces by what was sold, where it went or the discount that was used. */
export function BreakdownSection({ range }: { range: { from: string; to: string } }) {
  const [group, setGroup] = useState<(typeof GROUPS)[number]>(GROUPS[0])
  const query = useQuery({
    ...rpc.admin.reports.breakdown.queryOptions({ input: { ...range, by: group.by } }),
    placeholderData: keepPreviousData,
  })
  // Until the new grouping arrives the old rows stay, under their own heading.
  const shown = GROUPS.find(({ by }) => by === query.data?.by) ?? group
  const name = (value: string) =>
    (shown.by === "country" ? countryName(value) : value) || shown.none
  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h2">Sales by {shown.label.toLowerCase()}</Heading>
          <Text size="small" className="text-muted-foreground">
            Goods without tax and shipping, after returns.
          </Text>
        </div>
        <Select
          size="small"
          value={group.by}
          onValueChange={(next) => setGroup(GROUPS.find(({ by }) => by === next) ?? GROUPS[0])}
        >
          <SelectTrigger aria-label="Group sales by" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GROUPS.map(({ by, label }) => (
              <SelectItem key={by} value={by}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {query.error ? (
        <Alert variant="error" role="alert">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="h-32 w-full" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {shown.by === "discount"
            ? "No discount was used in this period."
            : "No product sales in this period."}
        </Text>
      ) : (
        query.data.currencies.map(({ currency, items }) => (
          <div key={currency} className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>{shown.label}</TableHeaderCell>
                  <TableHeaderCell className="text-right">Orders</TableHeaderCell>
                  <TableHeaderCell className="text-right">Sold</TableHeaderCell>
                  <TableHeaderCell className="text-right">Returned</TableHeaderCell>
                  {shown.by === "discount" ? (
                    <TableHeaderCell className="text-right">Discount</TableHeaderCell>
                  ) : null}
                  <TableHeaderCell className="text-right">Sales ({currency})</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: two products can share a name
                  <TableRow key={`${item.name}-${index}`}>
                    <TableCell>{name(item.name)}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.orders}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.returned}</TableCell>
                    {item.discount === null ? null : (
                      <TableCell className="text-right tabular-nums">
                        <Money amount={item.discount} currency={currency} />
                      </TableCell>
                    )}
                    <TableCell className="text-right tabular-nums">
                      <Money amount={item.sales} currency={currency} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ))
      )}
    </Container>
  )
}
