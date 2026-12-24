import { Alert, Button, Skeleton, StatusBadge } from "@openmers/ui"
import { BadgeDollarSign } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import { CreatePriceListDialog } from "./CreatePriceListDialog"
import { NoPriceVariantsSection } from "./NoPriceVariantsSection"
import { priceListFacts } from "./priceListFacts"

/** Settings → Price lists: a row opens the list with its prices, settings and rule. */
export function PriceListsPage() {
  const canWrite = usePermissions().can("prices:write")
  const [creating, setCreating] = useState(false)
  const query = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))

  return (
    <SettingsPage
      title={m.price_lists_2()}
      action={
        canWrite ? (
          <Button type="button" size="small" variant="secondary" onClick={() => setCreating(true)}>
            {m.create_price_list()}
          </Button>
        ) : null
      }
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-24" />
      ) : query.data.length === 0 ? (
        <EmptyCard>{m.no_price_lists_yet()}</EmptyCard>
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
      {canWrite ? <CreatePriceListDialog open={creating} onOpenChange={setCreating} /> : null}
    </SettingsPage>
  )
}
