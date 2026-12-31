import {
  Alert,
  Container,
  Heading,
  SkeletonCard,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"

const LOW_STOCK_LIMIT = 50

/** Channel variants whose available stock is at or below the channel's low-stock threshold, lowest first. */
export function LowStockSection() {
  const query = useQuery(
    rpc.admin.reports.lowStock.queryOptions({
      input: { limit: LOW_STOCK_LIMIT },
    }),
  )

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.low_stock()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {query.data
            ? m.variants_with_or_fewer_available_in_this_channel({
                threshold: query.data.threshold,
              })
            : m.variants_at_or_below_this_channels_low_stock()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-32" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_low_stock_variants()}
        </Text>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHeaderCell>{m.product()}</TableHeaderCell>
                <TableHeaderCell>{m.sku()}</TableHeaderCell>
                <TableHeaderCell className="text-end">{m.available()}</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {query.data.items.map((item) => (
                <TableRow key={item.variantPublicId}>
                  <TableCell>
                    {item.variantPublicId ? (
                      <Link
                        to="/settings/stock/$variantPublicId"
                        params={{ variantPublicId: item.variantPublicId }}
                        className="block max-w-xs truncate hover:underline"
                      >
                        {item.productName}
                      </Link>
                    ) : (
                      <span className="block max-w-xs truncate">{item.productName}</span>
                    )}
                    {item.variantName ? (
                      <Text size="small" className="text-muted-foreground">
                        {item.variantName}
                      </Text>
                    ) : null}
                  </TableCell>
                  <TableCell>{item.sku ?? "—"}</TableCell>
                  <TableCell className="text-end tabular-nums">{item.available}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Container>
  )
}
