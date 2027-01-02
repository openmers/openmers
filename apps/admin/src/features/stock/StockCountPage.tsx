import {
  Alert,
  Button,
  Container,
  Heading,
  Input,
  Label,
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
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { ChoiceField } from "../../components/ChoiceField"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { stockName } from "./stockForm"
import { useStockCount } from "./useStockCount"

const PAGE_SIZE = 50

/** Counting one warehouse: type what is on the shelf next to what the shop expects, then save. */
export function StockCountPage() {
  const [chosen, setChosen] = useState("")
  const [q, setQ] = useState("")
  const pages = useCursorPages(PAGE_SIZE)
  const places = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} }))
  const location = chosen || places.data?.[0]?.publicId || ""
  const count = useStockCount(location)
  const levels = useQuery({
    ...rpc.admin.stock.levels.list.queryOptions({
      input: {
        locationPublicId: location,
        cursor: pages.cursor,
        limit: PAGE_SIZE,
        q: q.trim() || undefined,
      },
    }),
    enabled: location !== "",
    placeholderData: keepPreviousData,
  })
  const error = places.error ?? levels.error
  const rows = levels.data?.items ?? []
  const { state } = pages.pagination(levels.data?.nextCursor)
  const turn = pages.pagination(levels.data?.nextCursor).onPaginationChange

  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Link to="/stock" className="text-sm font-medium hover:underline">
          {m.stock_2()}
        </Link>
        <Heading level="h2">{m.count_stock()}</Heading>
        <Text className="text-muted-foreground">{m.leave_a_row_empty_if_you_did_not()}</Text>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <ChoiceField
          id="count-location"
          label={m.location()}
          value={location}
          options={(places.data ?? []).map((item) => ({ value: item.publicId, label: item.name }))}
          disabled={count.typedCount > 0}
          onChange={(value) => {
            setChosen(value)
            pages.reset()
          }}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor="count-search">{m.search()}</Label>
          <Input
            id="count-search"
            type="search"
            maxLength={100}
            value={q}
            placeholder={m.sku_barcode_or_product()}
            onChange={(event) => {
              setQ(event.target.value)
              pages.reset()
            }}
          />
        </div>
      </div>
      {error ? <Alert variant="error">{toApiError(error).message}</Alert> : null}
      {count.problem ? <Alert variant="error">{count.problem}</Alert> : null}
      {levels.isPending && !error ? (
        <SkeletonCard className="h-40" />
      ) : rows.length === 0 ? (
        <Text className="text-muted-foreground">{m.no_stock_at_this_location_matches()}</Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.product()}</TableHeaderCell>
              <TableHeaderCell>{m.sku()}</TableHeaderCell>
              <TableHeaderCell>{m.shelf()}</TableHeaderCell>
              <TableHeaderCell>{m.expected()}</TableHeaderCell>
              <TableHeaderCell>{m.counted()}</TableHeaderCell>
              <TableHeaderCell>{m.difference()}</TableHeaderCell>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const difference = count.difference(row)
              return (
                <TableRow key={row.variantId}>
                  <TableCell>{stockName(row)}</TableCell>
                  <TableCell>{row.sku}</TableCell>
                  <TableCell>{row.bin ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{row.onHand}</TableCell>
                  <TableCell>
                    <Input
                      inputMode="numeric"
                      size="small"
                      className="w-28"
                      aria-label={m.counted_2({ sku: row.sku })}
                      aria-invalid={count.invalid(row.variantId) ? true : undefined}
                      value={count.value(row.variantId)}
                      onChange={(event) => count.type(row, event.target.value)}
                    />
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {difference === null ? "—" : difference > 0 ? `+${difference}` : difference}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button
            variant="secondary"
            size="small"
            disabled={state.pageIndex === 0}
            onClick={() => turn({ pageIndex: state.pageIndex - 1 })}
          >
            {m.previous()}
          </Button>
          <Button
            variant="secondary"
            size="small"
            disabled={!levels.data?.nextCursor}
            onClick={() => turn({ pageIndex: state.pageIndex + 1 })}
          >
            {m.next()}
          </Button>
        </div>
        <Button
          isLoading={count.saving}
          disabled={count.typedCount === 0 || !count.valid}
          onClick={count.save}
        >
          {count.typedCount > 0 ? m.save_count({ typedCount: count.typedCount }) : m.save_count_2()}
        </Button>
      </div>
    </Container>
  )
}
