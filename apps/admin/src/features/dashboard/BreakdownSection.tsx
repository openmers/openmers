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
  SkeletonCard,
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
import { lower } from "../../lib/text"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

const GROUPS = [
  { by: "product", label: m.product(), none: m.deleted_product() },
  { by: "collection", label: m.collection(), none: m.unnamed() },
  { by: "vendor", label: m.vendor(), none: m.no_vendor() },
  { by: "product_type", label: m.product_type(), none: m.no_type() },
  { by: "country", label: m.country(), none: m.unknown() },
  { by: "discount", label: m.discount(), none: m.unnamed() },
] as const

const countries = new Intl.DisplayNames([getLocale()], { type: "region" })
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
          <Heading level="h2">{m.sales_by({ label: lower(shown.label) })}</Heading>
          <Text size="small" className="text-muted-foreground">
            {m.goods_without_tax_and_shipping_after_returns()}
          </Text>
        </div>
        <Select
          size="small"
          value={group.by}
          onValueChange={(next) => setGroup(GROUPS.find(({ by }) => by === next) ?? GROUPS[0])}
        >
          <SelectTrigger aria-label={m.group_sales_by()} className="w-40">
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
        <SkeletonCard className="h-32" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {shown.by === "discount"
            ? m.no_discount_was_used_in_this_period()
            : m.no_product_sales_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map(({ currency, items }) => (
          <div key={currency} className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>{shown.label}</TableHeaderCell>
                  <TableHeaderCell className="text-end">{m.orders()}</TableHeaderCell>
                  <TableHeaderCell className="text-end">{m.sold()}</TableHeaderCell>
                  <TableHeaderCell className="text-end">{m.returned()}</TableHeaderCell>
                  {shown.by === "discount" ? (
                    <TableHeaderCell className="text-end">{m.discount()}</TableHeaderCell>
                  ) : null}
                  <TableHeaderCell className="text-end">{m.sales({ currency })}</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: two products can share a name
                  <TableRow key={`${item.name}-${index}`}>
                    <TableCell>{name(item.name)}</TableCell>
                    <TableCell className="text-end tabular-nums">{item.orders}</TableCell>
                    <TableCell className="text-end tabular-nums">{item.quantity}</TableCell>
                    <TableCell className="text-end tabular-nums">{item.returned}</TableCell>
                    {item.discount === null ? null : (
                      <TableCell className="text-end tabular-nums">
                        <Money amount={item.discount} currency={currency} />
                      </TableCell>
                    )}
                    <TableCell className="text-end tabular-nums">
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
