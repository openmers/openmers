import { Alert, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { BreakdownSection } from "./BreakdownSection"
import { ExportSection } from "./ExportSection"
import { LiveCard } from "./LiveCard"
import { LowStockSection } from "./LowStockSection"
import { NewReturningSection } from "./NewReturningSection"
import { PaymentMethodsSection } from "./PaymentMethodsSection"
import { ProfitSection } from "./ProfitSection"
import { RangeSelector } from "./RangeSelector"
import { RebuildButton } from "./RebuildButton"
import { RecentOrders } from "./RecentOrders"
import {
  type DayRange,
  dayInTimeZone,
  type RangePreset,
  rangeForPreset,
  shiftDay,
} from "./reportMath"
import { SalesChart } from "./SalesChart"
import { SearchesSection } from "./SearchesSection"
import { SetupChecklistCard } from "./SetupChecklistCard"
import { StatCards } from "./StatCards"
import { TaxSummarySection } from "./TaxSummarySection"
import { ToDoCard } from "./ToDoCard"
import { TopCustomersSection } from "./TopCustomersSection"
import { TopProductsTable } from "./TopProductsTable"
import { VisitsSection } from "./VisitsSection"

/** `/home`: channel-scoped sales overview, top products, recent orders and a summary rebuild. */
export function Dashboard() {
  const { data: me } = useQuery(meQuery())
  const { can } = usePermissions()
  const canRead = can("reports:read")
  const canOrders = can("orders:read")
  const canRebuild = can("settings:write")

  const [preset, setPreset] = useState<RangePreset>("last7")
  const [custom, setCustom] = useState<DayRange>({ from: "", to: "" })
  const today = dayInTimeZone(Date.now(), me?.timezone ?? "UTC")
  const range = rangeForPreset(preset, today, {
    from: custom.from || shiftDay(today, -6),
    to: custom.to || today,
  })

  const overview = useQuery({
    ...rpc.admin.reports.overview.queryOptions({ input: range }),
    enabled: canRead,
  })
  const topProducts = useQuery({
    ...rpc.admin.reports.topProducts.queryOptions({ input: range }),
    enabled: canRead,
  })
  const taxSummary = useQuery({
    ...rpc.admin.reports.taxSummary.queryOptions({ input: range }),
    enabled: canRead,
  })

  const recentOrders = canOrders ? (
    <Container className="flex flex-col gap-3">
      <Heading level="h2">{m.recent_orders()}</Heading>
      <RecentOrders />
    </Container>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      <SetupChecklistCard />
      <Container className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Heading level="h1">{m.dashboard()}</Heading>
          <Text className="text-muted-foreground">{m.welcome({ name: me?.admin.name ?? "" })}</Text>
        </div>
        {canRead ? (
          <RangeSelector
            preset={preset}
            onPreset={setPreset}
            custom={custom}
            onCustom={setCustom}
            today={today}
          />
        ) : null}
      </Container>

      {canOrders ? <ToDoCard /> : null}

      {canRead ? (
        <>
          {overview.error ? (
            <Alert variant="error" role="alert">
              {toApiError(overview.error).message}
            </Alert>
          ) : !overview.data ? (
            <Skeleton className="h-40 w-full" />
          ) : overview.data.currencies.length === 0 ? (
            <Alert variant="info">{m.no_sales_in_this_period()}</Alert>
          ) : (
            overview.data.currencies.map((row) => (
              <Container key={row.currency} className="flex flex-col gap-4">
                <Heading level="h2">{row.currency}</Heading>
                <StatCards currency={row.currency} current={row.current} previous={row.previous} />
                <SalesChart currency={row.currency} days={row.days} />
              </Container>
            ))
          )}

          <LiveCard />

          <VisitsSection range={range} />

          <SearchesSection range={range} />

          <ProfitSection range={range} />

          <BreakdownSection range={range} />

          {recentOrders}

          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.top_products()}</Heading>
            {topProducts.error ? (
              <Alert variant="error" role="alert">
                {toApiError(topProducts.error).message}
              </Alert>
            ) : !topProducts.data ? (
              <Skeleton className="h-32 w-full" />
            ) : topProducts.data.currencies.length === 0 ? (
              <Text size="small" className="text-muted-foreground">
                {m.no_product_sales_in_this_period()}
              </Text>
            ) : (
              topProducts.data.currencies.map((row) => (
                <div key={row.currency} className="flex flex-col gap-2">
                  <Text weight="plus">{row.currency}</Text>
                  <TopProductsTable currency={row.currency} items={row.items} />
                </div>
              ))
            )}
          </Container>

          <TopCustomersSection range={range} />

          <PaymentMethodsSection range={range} />

          <NewReturningSection range={range} />

          <LowStockSection />

          {taxSummary.error ? (
            <Alert variant="error" role="alert">
              {toApiError(taxSummary.error).message}
            </Alert>
          ) : !taxSummary.data ? (
            <Skeleton className="h-32 w-full" />
          ) : (
            <TaxSummarySection currencies={taxSummary.data.currencies} range={range} />
          )}

          <ExportSection today={today} />

          {canRebuild ? (
            <Container>
              <RebuildButton />
            </Container>
          ) : null}
        </>
      ) : (
        recentOrders
      )}
    </div>
  )
}
