import { Alert, Container, Skeleton, Text } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { FollowPriceList } from "./FollowPriceList"
import { PriceEntriesTable } from "./PriceEntriesTable"
import { PriceListActions } from "./PriceListActions"
import { priceListFacts } from "./priceListFacts"
import { type VariantSearchPick, VariantSearchPicker } from "./VariantSearchPicker"

/** Price list detail: pick variants by name or SKU, then edit amount and compare-at in major units. */
export function PriceListDetailPage({ priceListId }: { priceListId: string }) {
  const { can } = usePermissions()
  const canWrite = can("prices:write")
  const [variants, setVariants] = useState<VariantSearchPick[]>([])
  const variantIds = variants.map((variant) => variant.publicId)
  const lists = useQuery(rpc.admin.priceLists.list.queryOptions({ input: {} }))
  const prices = useQuery({
    ...rpc.admin.prices.get.queryOptions({
      input: { variantPublicIds: variantIds, priceListPublicIds: [priceListId] },
    }),
    enabled: variantIds.length > 0,
    // Keeps the table mounted (and typed prices) while a newly added variant loads.
    placeholderData: keepPreviousData,
  })
  const list = lists.data?.find((item) => item.publicId === priceListId)
  usePageTitle(list?.name)

  function addVariant(pick: VariantSearchPick) {
    setVariants((current) =>
      current.some((variant) => variant.publicId === pick.publicId) ? current : [...current, pick],
    )
  }

  return (
    <SettingsPage
      title={list ? list.name : m.price_list()}
      hint={list ? priceListFacts(list) : null}
      action={list && canWrite ? <PriceListActions list={list} /> : null}
    >
      {lists.error ? (
        <Alert variant="error">{toApiError(lists.error).message}</Alert>
      ) : !lists.data ? (
        <Skeleton className="h-24" />
      ) : !list ? (
        <Alert variant="error">{m.this_price_list_was_not_found()}</Alert>
      ) : (
        <>
          {canWrite && !list.isDefault ? (
            <FollowPriceList key={list.publicId} list={list} lists={lists.data} />
          ) : null}
          <SettingsSection title={m.price_list_prices()}>
            <Container className="flex flex-col gap-4">
              <VariantSearchPicker selected={variants} onSelect={addVariant} />
              {variantIds.length === 0 ? (
                <Text size="small" className="text-muted-foreground">
                  {m.add_a_variant_to_view_and_edit_its()}
                </Text>
              ) : prices.error ? (
                <Alert variant="error">{toApiError(prices.error).message}</Alert>
              ) : !prices.data ? (
                <Skeleton className="h-24" />
              ) : (
                <PriceEntriesTable
                  priceListId={priceListId}
                  currency={list.currency}
                  variantIds={variantIds}
                  rows={prices.data}
                  canWrite={canWrite}
                />
              )}
            </Container>
          </SettingsSection>
        </>
      )}
    </SettingsPage>
  )
}
