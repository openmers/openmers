import { Alert, Badge, buttonVariants, Skeleton, Switch, toast } from "@openmers/ui"
import { Globe } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { languageName } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { MarketDialog } from "./MarketDialog"
import type { MarketRow } from "./marketForm"

const linkTo = (market: string) => ({
  to: "/settings/markets/$market" as const,
  params: { market },
})

/** Settings → Markets: the active channel's currency/language bundles; `market` is an id or "new". */
export function MarketsPage({ market: opened }: { market?: string }) {
  const queryClient = useQueryClient()
  const canWrite = usePermissions().can("settings:write")
  const query = useQuery(rpc.admin.markets.list.queryOptions())
  const toggle = useMutation({
    mutationFn: ({ id, enabled }: MarketRow) =>
      rpc.admin.markets.update({ id, patch: { enabled: !enabled } }),
    onSuccess: () => {
      toast.success(m.market_updated())
      return queryClient.invalidateQueries({ queryKey: rpc.admin.markets.key() })
    },
    onError: (error) => toast.error(toApiError(error).message),
  })

  if (query.error) return <Alert variant="error">{toApiError(query.error).message}</Alert>
  if (!query.data) return <Skeleton className="h-48 w-full" />
  const current = query.data.find(({ id }) => id === opened)
  if (opened && !current && !(opened === "new" && canWrite)) return <NotFound />

  return (
    <>
      {opened ? <MarketDialog key={opened} market={current} canWrite={canWrite} /> : null}
      <SettingsPage
        inert={opened !== undefined}
        title={m.markets()}
        hint={m.a_market_is_a_currency_and_a_language()}
        action={
          canWrite ? (
            <Link
              {...linkTo("new")}
              className={buttonVariants({ size: "small", variant: "secondary" })}
            >
              {m.new_market()}
            </Link>
          ) : null
        }
      >
        {query.data.length === 0 ? (
          <EmptyCard>{m.no_markets_yet()}</EmptyCard>
        ) : (
          <LinkRows label={m.markets()}>
            {query.data.map((market) => (
              <LinkRow
                key={market.id}
                link={linkTo(market.id)}
                icon={Globe}
                title={market.name}
                hint={[
                  market.currency,
                  languageName(market.lang),
                  m.variants_priced_in({
                    count: market.pricedVariantCount,
                    currency: market.currency,
                  }),
                ].join(" · ")}
                end={
                  <>
                    {market.position === 0 ? <Badge>{m.primary()}</Badge> : null}
                    <Switch
                      aria-label={m.toggle({ name: market.name })}
                      checked={market.enabled}
                      disabled={!canWrite || toggle.isPending}
                      onCheckedChange={() => toggle.mutate(market)}
                    />
                  </>
                }
              />
            ))}
          </LinkRows>
        )}
      </SettingsPage>
    </>
  )
}
