import {
  Alert,
  Button,
  Container,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SkeletonCard,
  Table,
  TableBody,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
} from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useDeferredValue, useState } from "react"
import { CursorPager } from "../../components/CursorPager"
import { SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { PriceFileActions } from "./PriceFileActions"
import { PriceTableRow } from "./PriceTableRow"
import type { ListedPrice } from "./priceEntry"
import type { PriceList } from "./priceForm"
import { usePriceEdits } from "./usePriceEdits"

const PAGE = 25
type Show = ListedPrice["origin"] | "all"

/** Every variant with its price in the list, to search, filter and edit in place. */
export function PriceTable({
  list,
  main,
  canWrite,
}: {
  list: PriceList
  /** The shop's own list, when this is another one. */
  main: PriceList | undefined
  canWrite: boolean
}) {
  const [q, setQ] = useState("")
  const [show, setShow] = useState<Show>("all")
  const pages = useCursorPages(PAGE)
  const edits = usePriceEdits(list)
  const search = useDeferredValue(q.trim())
  const prices = useQuery({
    ...rpc.admin.prices.list.queryOptions({
      input: {
        priceListPublicId: list.publicId,
        limit: PAGE,
        ...(search ? { q: search } : {}),
        ...(show === "all" ? {} : { show }),
        ...(pages.cursor ? { cursor: pages.cursor } : {}),
      },
    }),
    placeholderData: keepPreviousData,
  })
  const follows = Boolean(list.follow)
  const choices: [Show, string][] = [
    ["all", m.show_all_prices()],
    ["fixed", m.show_fixed_prices()],
    ...(follows ? ([["rule", m.show_rule_prices()]] as [Show, string][]) : []),
    ["none", m.show_no_prices()],
  ]

  return (
    <SettingsSection
      title={m.price_list_prices()}
      hint={canWrite ? (follows ? m.empty_price_follows_rule() : m.empty_price_removes()) : null}
      action={<PriceFileActions list={list} canWrite={canWrite} />}
    >
      <Container className="flex flex-col gap-4">
        <div className="flex flex-wrap gap-2">
          <Input
            type="search"
            className="min-w-48 flex-1"
            value={q}
            placeholder={m.search_prices()}
            aria-label={m.search_prices()}
            onChange={(event) => {
              setQ(event.target.value)
              pages.reset()
            }}
          />
          <Select
            value={show}
            onValueChange={(next) => {
              setShow(next as Show)
              pages.reset()
            }}
          >
            <SelectTrigger aria-label={m.show_prices()} className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {choices.map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {prices.error ? (
          <Alert variant="error">{toApiError(prices.error).message}</Alert>
        ) : !prices.data ? (
          <SkeletonCard className="h-48" />
        ) : prices.data.items.length === 0 ? (
          <Text size="small" className="text-muted-foreground">
            {m.no_variants_match()}
          </Text>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHeaderCell>{m.product()}</TableHeaderCell>
                  {main ? <TableHeaderCell>{m.main_price()}</TableHeaderCell> : null}
                  <TableHeaderCell>{m.price()}</TableHeaderCell>
                  <TableHeaderCell>{m.compare_at()}</TableHeaderCell>
                </TableRow>
              </TableHeader>
              <TableBody>
                {prices.data.items.map((row) => (
                  <PriceTableRow
                    key={row.variantPublicId}
                    row={row}
                    currency={list.currency}
                    mainCurrency={main?.currency}
                    follows={follows}
                    canWrite={canWrite}
                    entry={edits.entry(row)}
                    error={edits.errors[row.variantPublicId]}
                    onChange={(change) => edits.change(row, change)}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <CursorPager pages={pages} nextCursor={prices.data?.nextCursor} />
        {edits.dirty ? (
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={edits.isPending}
              onClick={edits.discard}
            >
              {m.cancel()}
            </Button>
            <Button type="button" isLoading={edits.isPending} onClick={edits.save}>
              {m.save_prices()}
            </Button>
          </div>
        ) : null}
      </Container>
    </SettingsSection>
  )
}
