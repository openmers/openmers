import { Alert, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { FollowPriceList } from "./FollowPriceList"
import { PriceListActions } from "./PriceListActions"
import { PriceTable } from "./PriceTable"
import { priceListFacts } from "./priceListFacts"

/** One price list: its rule and its prices. */
export function PriceListDetailPage({ priceListId }: { priceListId: string }) {
  const { can } = usePermissions()
  const canWrite = can("prices:write")
  const lists = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))
  const list = lists.data?.find((item) => item.publicId === priceListId)
  usePageTitle(list?.name)

  return (
    <SettingsPage
      title={list ? list.name : m.price_list()}
      hint={list ? priceListFacts(list) : null}
      action={list && canWrite ? <PriceListActions list={list} /> : null}
    >
      {lists.error ? (
        <Alert variant="error">{toApiError(lists.error).message}</Alert>
      ) : !lists.data ? (
        <SkeletonCard className="h-24" />
      ) : !list ? (
        <Alert variant="error">{m.this_price_list_was_not_found()}</Alert>
      ) : (
        <>
          {canWrite && !list.isDefault ? (
            <FollowPriceList key={list.publicId} list={list} lists={lists.data} />
          ) : null}
          <PriceTable
            key={`prices-${list.publicId}`}
            list={list}
            main={lists.data.find((other) => other.isDefault && other !== list)}
            canWrite={canWrite}
          />
        </>
      )}
    </SettingsPage>
  )
}
