import { Alert, Badge, buttonVariants, Container, SkeletonCard, StatusBadge } from "@openmers/ui"
import { Plus, Upload, Warehouse } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { NotFound } from "../shell/NotFound"
import { LocationPage } from "./LocationPage"
import { LowStockThresholdForm } from "./LowStockThresholdForm"
import { OpenVariantStock } from "./OpenVariantStock"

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

  if (current || adding) {
    return <LocationPage key={opened} location={current} canWrite={canWrite} />
  }

  const create = canWrite ? (
    <>
      <Link
        to="/settings/stock/import"
        className={buttonVariants({ size: "small", variant: "secondary" })}
      >
        <Upload aria-hidden />
        {m.import_stock_csv()}
      </Link>
      <Link {...linkTo("new")} className={buttonVariants({ size: "small", variant: "secondary" })}>
        <Plus aria-hidden />
        {m.create_location()}
      </Link>
    </>
  ) : null
  return (
    <SettingsPage title={m.stock()}>
      <SettingsSection
        title={m.stock_locations()}
        action={query.data?.length === 0 ? null : create}
      >
        {query.error ? (
          <Alert variant="error">{toApiError(query.error).message}</Alert>
        ) : !query.data ? (
          <SkeletonCard className="h-24" />
        ) : query.data.length === 0 ? (
          <EmptyCard
            icon={Warehouse}
            title={m.no_locations_yet()}
            description={m.no_locations_hint()}
          >
            {create}
          </EmptyCard>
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
  )
}
