import type { OfferKind } from "@openmers/contract/offers"
import { Alert, buttonVariants, formatDate, SkeletonCard } from "@openmers/ui"
import { Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { OFFER_LOOKS, type Offer } from "./kinds"
import { OfferStatus } from "./OfferStatus"

function facts({ startsAt, endsAt, stats }: Offer): string {
  const day = (time: number | null) => (time === null ? "…" : formatDate(time))
  const dates = startsAt === null && endsAt === null ? [] : [`${day(startsAt)} – ${day(endsAt)}`]
  return [...dates, m.offers_stats(stats)].join(" · ")
}

/** The sales tools of one kind. */
export function OfferListPage({ kind }: { kind: OfferKind }) {
  const canWrite = usePermissions().can("promotions:write")
  const query = useQuery(rpc.admin.offers.list.queryOptions({ input: { kind } }))
  const { many, hint, icon } = OFFER_LOOKS[kind]
  const offers = query.data?.items ?? []
  const create = canWrite ? (
    <Link
      to="/offers/$kind/new"
      params={{ kind }}
      className={buttonVariants({ size: "small", variant: "primary" })}
    >
      <Plus aria-hidden />
      {m.offers_new()}
    </Link>
  ) : null
  return (
    <SettingsPage title={many} hint={hint} action={create}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : offers.length === 0 ? (
        <EmptyCard icon={icon} title={m.offers_empty()} description={hint} />
      ) : (
        <LinkRows label={many}>
          {offers.map((offer) => (
            <LinkRow
              key={offer.publicId}
              link={{
                to: "/offers/$kind/$offerId",
                params: { kind, offerId: offer.publicId },
              }}
              icon={icon}
              title={offer.name}
              hint={facts(offer)}
              end={<OfferStatus status={offer.status} />}
            />
          ))}
        </LinkRows>
      )}
    </SettingsPage>
  )
}
