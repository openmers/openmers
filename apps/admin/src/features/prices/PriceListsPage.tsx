import { Alert, buttonVariants, SkeletonCard, StatusBadge } from "@openmers/ui"
import { BadgeDollarSign, Plus } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import { NoPriceVariantsSection } from "./NoPriceVariantsSection"
import { priceListFacts } from "./priceListFacts"

/** Settings → Price lists: a row opens the list with its prices, settings and rule. */
export function PriceListsPage() {
  const canWrite = usePermissions().can("prices:write")
  const query = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))

  const create = canWrite ? (
    <Link
      to="/settings/prices/new"
      className={buttonVariants({ size: "small", variant: "secondary" })}
    >
      <Plus aria-hidden />
      {m.create_price_list()}
    </Link>
  ) : null
  return (
    <SettingsPage title={m.price_lists_2()} action={query.data?.length === 0 ? null : create}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard
          icon={BadgeDollarSign}
          title={m.no_price_lists_yet()}
          description={m.no_price_lists_hint()}
        >
          {create}
        </EmptyCard>
      ) : (
        <LinkRows label={m.price_lists_2()}>
          {query.data.map((list) => (
            <LinkRow
              key={list.publicId}
              link={{ to: "/settings/prices/$priceListId", params: { priceListId: list.publicId } }}
              icon={BadgeDollarSign}
              title={list.name}
              hint={priceListFacts(list)}
              end={
                <StatusBadge color={list.status === "active" ? "green" : "grey"}>
                  {statusLabel(list.status)}
                </StatusBadge>
              }
            />
          ))}
        </LinkRows>
      )}
      <NoPriceVariantsSection
        priceListId={query.data?.find((list) => list.type === "base")?.publicId}
      />
    </SettingsPage>
  )
}
