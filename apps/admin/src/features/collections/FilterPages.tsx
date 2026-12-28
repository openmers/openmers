import { Alert, Skeleton } from "@openmers/ui"
import { ListFilter } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { rowCardClass } from "../../components/LinkRows"
import { EmptyCard, SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { mainTranslation, useShopLanguages } from "../../lib/languages"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { usePageTitle } from "../shell/usePageTitle"
import { FilterPageRow } from "./FilterPageRow"

/** The filters of a collection, and which of them have a page of their own in search engines. */
export function FilterPages({ publicId }: { publicId: string }) {
  const { can } = usePermissions()
  const languages = useShopLanguages()
  const collection = useQuery(rpc.admin.collections.get.queryOptions({ input: { publicId } }))
  const pages = useQuery(rpc.admin.collections.filterPages.queryOptions({ input: { publicId } }))
  const name = mainTranslation(collection.data?.translations ?? [], languages)?.name || publicId
  usePageTitle(m.filter_pages(), { label: name, to: `/collections/${publicId}` })
  const error = collection.error ?? pages.error
  if (error) return <Alert variant="error">{toApiError(error).message}</Alert>
  if (!collection.data || !pages.data) return <Skeleton className="h-96 w-full" />
  const { canAdd, items } = pages.data
  const { translations } = collection.data
  const facets = [...new Set(items.map((item) => item.facetCode))]

  return (
    <SettingsPage title={m.filter_pages()} hint={m.filter_pages_hint()}>
      {canAdd ? null : <Alert>{m.filter_pages_too_deep()}</Alert>}
      {facets.length === 0 ? (
        <EmptyCard
          icon={ListFilter}
          title={m.no_filters_here_yet()}
          description={m.give_the_products_facet_values_first()}
        />
      ) : null}
      {facets.map((code) => {
        const values = items.filter((item) => item.facetCode === code)
        const facetName = values[0]?.facetName ?? code
        return (
          <SettingsSection key={code} title={facetName}>
            <ul aria-label={facetName} className={rowCardClass}>
              {values.map((item) => (
                <FilterPageRow
                  key={item.code}
                  item={item}
                  parent={{ publicId, translations }}
                  languages={languages}
                  canCreate={canAdd && can("products:write")}
                />
              ))}
            </ul>
          </SettingsSection>
        )
      })}
    </SettingsPage>
  )
}
