import { Alert, Badge, buttonVariants, Container, Skeleton, StatusBadge } from "@openmers/ui"
import { Warehouse } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { LocationDialog } from "./LocationDialog"
import { LowStockThresholdForm } from "./LowStockThresholdForm"
import { OpenVariantStock } from "./OpenVariantStock"
import { StockImportButton } from "./StockImportButton"

const linkTo = (location: string) => ({
  to: "/settings/stock/locations/$location" as const,
  params: { location },
})

/** Settings → Stock: warehouses, the low-stock limit and a way to one variant's stock. */
export function StockLocationsPage({ location: opened }: { location?: string }) {
  const { can } = usePermissions()
  const canWrite = can("stock:write")
  const query = useQuery(rpc.admin.stock.locations.list.queryOptions({ input: {} }))
  const current = query.data?.find(({ publicId }) => publicId === opened)
  const adding = opened === "new" && canWrite
  if (opened && query.data && !current && !adding) return <NotFound />

  return (
    <>
      {current || adding ? (
        <LocationDialog key={opened} location={current} canWrite={canWrite} />
      ) : null}
      <SettingsPage inert={current !== undefined || adding} title={m.stock()}>
        <SettingsSection
          title={m.stock_locations()}
          action={
            canWrite ? (
              <>
                <StockImportButton />
                <Link
                  {...linkTo("new")}
                  className={buttonVariants({ size: "small", variant: "secondary" })}
                >
                  {m.create_location()}
                </Link>
              </>
            ) : null
          }
        >
          {query.error ? (
            <Alert variant="error">{toApiError(query.error).message}</Alert>
          ) : !query.data ? (
            <Skeleton className="h-24" />
          ) : query.data.length === 0 ? (
            <EmptyCard>{m.no_locations_yet()}</EmptyCard>
          ) : (
            <LinkRows label={m.stock_locations()}>
              {query.data.map((location) => (
                <LinkRow
                  key={location.publicId}
                  link={linkTo(location.publicId)}
                  icon={Warehouse}
                  title={location.name}
                  hint={[
                    location.city,
                    location.countryCode,
                    location.channelPriority === null
                      ? null
                      : m.priority_n({ priority: location.channelPriority }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  end={
                    <>
                      {location.pickupEnabled ? <Badge>{m.pickup()}</Badge> : null}
                      <StatusBadge color={location.active ? "green" : "grey"}>
                        {location.active ? m.active() : m.not_active()}
                      </StatusBadge>
                    </>
                  }
                />
              ))}
            </LinkRows>
          )}
        </SettingsSection>
        {can("settings:read") ? (
          <SettingsSection title={m.low_stock_threshold()}>
            <Container>
              <LowStockThresholdForm />
            </Container>
          </SettingsSection>
        ) : null}
        <SettingsSection title={m.variant_stock()} hint={m.variant_stock_hint()}>
          <OpenVariantStock />
        </SettingsSection>
      </SettingsPage>
    </>
  )
}
