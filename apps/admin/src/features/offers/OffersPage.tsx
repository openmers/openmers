import { OFFER_KINDS } from "@openmers/contract/offers"
import { Alert, StatusBadge } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { m } from "../../paraglide/messages.js"
import { OFFER_LOOKS } from "./kinds"

/** Every kind of sales tool, and how many of it are live. */
export function OffersPage() {
  const query = useQuery(rpc.admin.offers.list.queryOptions({ input: {} }))
  const live = (kind: string) =>
    query.data?.items.filter((offer) => offer.kind === kind && offer.status === "live").length ?? 0
  return (
    <SettingsPage title={m.offers_title()} hint={m.offers_hint()}>
      {query.error ? <Alert variant="error">{toApiError(query.error).message}</Alert> : null}
      <LinkRows label={m.offers_title()}>
        {OFFER_KINDS.map((kind) => {
          const { many, hint, icon } = OFFER_LOOKS[kind]
          const count = live(kind)
          return (
            <LinkRow
              key={kind}
              link={{ to: "/offers/$kind", params: { kind } }}
              icon={icon}
              title={many}
              hint={hint}
              end={
                query.data ? (
                  <StatusBadge color={count > 0 ? "green" : "grey"}>
                    {count > 0 ? m.offers_count({ count }) : m.offers_none_live()}
                  </StatusBadge>
                ) : null
              }
            />
          )
        })}
      </LinkRows>
    </SettingsPage>
  )
}
