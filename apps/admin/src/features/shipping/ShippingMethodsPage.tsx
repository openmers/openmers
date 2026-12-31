import { Alert, buttonVariants, Heading, SkeletonCard, Text } from "@openmers/ui"
import { Plus, Truck } from "@openmers/ui/icons"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { DocumentTemplatesSection } from "../documentTemplates/DocumentTemplatesSection"
import { PageContainer } from "../shell/PageContainer"
import { DeliveryRulesSection } from "./DeliveryRulesSection"
import { ShippingOptionsCard } from "./ShippingOptionsCard"
import { calculatorLabel } from "./shippingCalculators"

export const SHIPPING_METHODS_PAGE_SIZE = 20

/** Settings → Shipping: the methods of the active channel, and how parcels are packed and sent. */
export function ShippingMethodsPage() {
  const pages = useCursorPages(SHIPPING_METHODS_PAGE_SIZE)
  const { can } = usePermissions()
  const query = useQuery({
    ...rpc.admin.shippingMethods.list.queryOptions({
      input: { cursor: pages.cursor, limit: SHIPPING_METHODS_PAGE_SIZE },
    }),
    placeholderData: keepPreviousData,
  })
  const tax = useQuery({
    ...rpc.admin.tax.categories.list.queryOptions({ input: {} }),
    enabled: can("products:read"),
  })
  const zoneName = (id: string | null) =>
    id === null ? m.everywhere() : (tax.data?.zones.find((zone) => zone.id === id)?.name ?? id)

  const create = can("settings:write") ? (
    <Link to="/settings/shipping/new" className={buttonVariants({ size: "small" })}>
      <Plus aria-hidden />
      {m.new_shipping_method()}
    </Link>
  ) : null
  return (
    <PageContainer>
      <div className="flex flex-wrap items-center gap-2">
        <Heading level="h1" className="me-auto">
          {m.shipping_methods()}
        </Heading>
        {query.data?.items.length === 0 ? null : create}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-48" />
      ) : query.data.items.length === 0 ? (
        <EmptyCard
          icon={Truck}
          title={m.no_shipping_methods()}
          description={m.no_shipping_methods_hint()}
        >
          {create}
        </EmptyCard>
      ) : (
        <LinkRows>
          {query.data.items.map(({ publicId, name, calculatorCode, zoneId }) => (
            <LinkRow
              key={publicId}
              link={{
                to: "/settings/shipping/$shippingMethodId",
                params: { shippingMethodId: publicId },
              }}
              title={name}
              hint={`${zoneName(zoneId)} · ${calculatorLabel(calculatorCode)}`}
            />
          ))}
        </LinkRows>
      )}
      <CursorPager pages={pages} nextCursor={query.data?.nextCursor} />
      <LinkRows>
        <LinkRow
          link={{ to: "/settings/shipping/estimates" }}
          title={m.delivery_estimates()}
          hint={m.delivery_estimates_hint()}
        />
      </LinkRows>
      <DeliveryRulesSection />
      <ShippingOptionsCard />
      <DocumentTemplatesSection />
    </PageContainer>
  )
}
