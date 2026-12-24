import { Alert, Button, Heading, Skeleton, Text } from "@openmers/ui"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { CursorPager } from "../../components/CursorPager"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { useCursorPages } from "../../lib/useCursorPages"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"
import { ShippingOptionsCard } from "./ShippingOptionsCard"
import { calculatorLabel } from "./shippingCalculators"

export const SHIPPING_METHODS_PAGE_SIZE = 20

/** Settings → Shipping: the methods of the active channel, and how parcels are packed and sent. */
export function ShippingMethodsPage() {
  const pages = useCursorPages(SHIPPING_METHODS_PAGE_SIZE)
  const navigate = useNavigate()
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

  return (
    <PageContainer>
      <div className="flex flex-wrap items-center gap-2">
        <Heading level="h1" className="me-auto">
          {m.shipping_methods()}
        </Heading>
        {can("settings:write") ? (
          <Button size="small" onClick={() => navigate({ to: "/settings/shipping/new" })}>
            {m.new_shipping_method()}
          </Button>
        ) : null}
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-48" />
      ) : query.data.items.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_shipping_methods()}. {m.methods_for_the_active_channel_appear_here()}
        </Text>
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
      <ShippingOptionsCard />
    </PageContainer>
  )
}
