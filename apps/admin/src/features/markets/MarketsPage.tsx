import {
  Alert,
  Badge,
  Button,
  Container,
  Heading,
  Skeleton,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { MarketDialog } from "./MarketDialog"
import { MissingTranslationsPanel } from "./MissingTranslationsPanel"
import type { MarketRow } from "./marketForm"

/** Settings -> Markets: the active channel's currency/language bundles. */
export function MarketsPage() {
  const queryClient = useQueryClient()
  const { can } = usePermissions()
  const canWrite = can("settings:write")
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<MarketRow | null>(null)
  const [missingMarket, setMissingMarket] = useState<MarketRow | null>(null)
  const query = useQuery(rpc.admin.markets.list.queryOptions())
  const refresh = () => queryClient.invalidateQueries({ queryKey: rpc.admin.markets.key() })

  const toggle = useMutation({
    mutationFn: (market: MarketRow) =>
      rpc.admin.markets.update({ id: market.id, patch: { enabled: !market.enabled } }),
    onSuccess: () => {
      toast.success(m.market_updated())
      void refresh()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })
  const remove = useMutation({
    mutationFn: (market: MarketRow) => rpc.admin.markets.delete({ id: market.id }),
    onSuccess: () => {
      toast.success(m.market_deleted())
      void refresh()
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  function openDialog(market: MarketRow | null) {
    setEditing(market)
    setOpen(true)
  }

  return (
    <Container className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Heading level="h2">{m.markets()}</Heading>
        {canWrite ? (
          <Button size="small" variant="secondary" onClick={() => openDialog(null)}>
            {m.new_market()}
          </Button>
        ) : null}
      </div>
      <Text size="small" className="text-muted-foreground">
        {m.a_market_is_a_currency_and_a_language()}
      </Text>
      {query.error ? (
        <Alert variant="error" className="mx-6">
          {toApiError(query.error).message}
        </Alert>
      ) : !query.data ? (
        <Skeleton className="mx-6 h-24" />
      ) : query.data.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_markets_yet()}
        </Text>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHeaderCell>{m.name()}</TableHeaderCell>
              <TableHeaderCell>{m.currency()}</TableHeaderCell>
              <TableHeaderCell>{m.prices()}</TableHeaderCell>
              <TableHeaderCell>{m.language()}</TableHeaderCell>
              <TableHeaderCell>{m.enabled()}</TableHeaderCell>
              <TableHeaderCell />
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.data.map((market) => (
              <TableRow key={market.id}>
                <TableCell>
                  {market.name}
                  {market.position === 0 ? <Badge className="ms-2">{m.primary()}</Badge> : null}
                </TableCell>
                <TableCell>{market.currency}</TableCell>
                <TableCell className="text-muted-foreground">
                  {m.variants_priced_in({
                    count: market.pricedVariantCount,
                    currency: market.currency,
                  })}
                </TableCell>
                <TableCell>{market.lang}</TableCell>
                <TableCell>
                  <Switch
                    aria-label={m.toggle({ name: market.name })}
                    checked={market.enabled}
                    disabled={!canWrite || toggle.isPending}
                    onCheckedChange={() => toggle.mutate(market)}
                  />
                </TableCell>
                <TableCell>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      setMissingMarket((current) => (current?.id === market.id ? null : market))
                    }
                  >
                    {m.missing_translations()}
                  </Button>
                  {canWrite ? (
                    <div className="mt-2 flex gap-2">
                      <Button size="small" variant="secondary" onClick={() => openDialog(market)}>
                        {m.edit()}
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(market)}
                      >
                        {m.delete()}
                      </Button>
                    </div>
                  ) : null}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {missingMarket ? (
        <div>
          <MissingTranslationsPanel key={missingMarket.id} market={missingMarket} />
        </div>
      ) : null}
      <MarketDialog open={open} market={editing} onOpenChange={setOpen} />
    </Container>
  )
}
