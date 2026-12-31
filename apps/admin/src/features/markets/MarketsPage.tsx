import { Alert, Badge, buttonVariants, SkeletonCard, Switch, toast } from "@openmers/ui"
import { Globe, Plus } from "@openmers/ui/icons"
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
import { MarketPage } from "./MarketPage"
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
  if (!query.data) return <SkeletonCard className="h-48" />
  const current = query.data.find(({ id }) => id === opened)
  if (opened && !current && !(opened === "new" && canWrite)) return <NotFound />

  if (opened) return <MarketPage key={opened} market={current} canWrite={canWrite} />

  const create = canWrite ? (
    <Link {...linkTo("new")} className={buttonVariants({ size: "small", variant: "secondary" })}>
      <Plus aria-hidden />
      {m.new_market()}
    </Link>
  ) : null
  return (
    <SettingsPage
      title={m.markets()}
      hint={m.a_market_is_a_currency_and_a_language()}
      action={query.data?.length === 0 ? null : create}
    >
      {query.data.length === 0 ? (
        <EmptyCard icon={Globe} title={m.no_markets_yet()} description={m.no_markets_hint()}>
          {create}
        </EmptyCard>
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
  )
}
